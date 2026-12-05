import * as THREE from "three";
import { VRM, VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader";
import { VRMAnimation } from "../../lib/VRMAnimation/VRMAnimation";
import { VRMLookAtSmootherLoaderPlugin } from "@/lib/VRMLookAtSmootherLoaderPlugin/VRMLookAtSmootherLoaderPlugin";
import { LipSync } from "../lipSync/lipSync";
import { EmoteController } from "../emoteController/emoteController";
import { Screenplay } from "../messages/messages";

/**
 * 3Dキャラクターを管理するクラス
 */
export class Model {
  public vrm?: VRM | null;
  public mixer?: THREE.AnimationMixer;
  public emoteController?: EmoteController;

  private _lookAtTargetParent: THREE.Object3D;
  private _lipSync?: LipSync;
  private _currentIdleAction?: THREE.AnimationAction;
  private _isPlayingMotion = false;

  // --- なでなで ---
  private _patActive = false;
  private _patTargetX = 0; // 頭中心からの手の相対位置（-1〜1, 右が正）
  private _patTargetY = 0; // 同上（下が正）
  private _patWeight = 0; // 0〜1 なでなで姿勢のブレンド率（なめらかに遷移）
  private _patX = 0;
  private _patY = 0;
  private _patTime = 0;
  // 加算前の回転を退避（アニメーションが当たっていないボーンで回転が累積しないように毎フレーム戻す）
  private _patSavedQuats = new Map<THREE.Object3D, THREE.Quaternion>();
  private static readonly _tmpQuat = new THREE.Quaternion();
  private static readonly _tmpEuler = new THREE.Euler();

  constructor(lookAtTargetParent: THREE.Object3D) {
    this._lookAtTargetParent = lookAtTargetParent;
    this._lipSync = new LipSync(new AudioContext());
  }

  public async loadVRM(url: string): Promise<void> {
    const loader = new GLTFLoader();
    loader.register(
      (parser) =>
        new VRMLoaderPlugin(parser, {
          lookAtPlugin: new VRMLookAtSmootherLoaderPlugin(parser),
        })
    );

    const gltf = await loader.loadAsync(url);

    const vrm = (this.vrm = gltf.userData.vrm);
    vrm.scene.name = "VRMRoot";

    VRMUtils.rotateVRM0(vrm);
    this.mixer = new THREE.AnimationMixer(vrm.scene);

    this.emoteController = new EmoteController(vrm, this._lookAtTargetParent);
  }

  public unLoadVrm() {
    if (this.vrm) {
      VRMUtils.deepDispose(this.vrm.scene);
      this.vrm = null;
    }
  }

  /**
   * VRMアニメーションを読み込む
   *
   * https://github.com/vrm-c/vrm-specification/blob/master/specification/VRMC_vrm_animation-1.0/README.ja.md
   */
  public async loadAnimation(vrmAnimation: VRMAnimation): Promise<void> {
    const { vrm, mixer } = this;
    if (vrm == null || mixer == null) {
      throw new Error("You have to load VRM first");
    }

    const clip = vrmAnimation.createAnimationClip(vrm);
    const action = mixer.clipAction(clip);
    action.play();
    this._currentIdleAction = action;
  }

  public async playMotionOnce(vrmAnimation: VRMAnimation): Promise<void> {
    const { vrm, mixer } = this;
    if (vrm == null || mixer == null || this._isPlayingMotion) return;
    this._isPlayingMotion = true;

    const clip = vrmAnimation.createAnimationClip(vrm);
    const motionAction = mixer.clipAction(clip);
    motionAction.setLoop(THREE.LoopOnce, 1);
    motionAction.clampWhenFinished = true;
    motionAction.reset();

    if (this._currentIdleAction) {
      motionAction.play();
      this._currentIdleAction.crossFadeTo(motionAction, 0.3, false);
    } else {
      motionAction.play();
    }

    await new Promise<void>((resolve) => {
      const onFinish = (event: THREE.Event) => {
        const action = (event as THREE.Event & { action: THREE.AnimationAction }).action;
        if (action !== motionAction) return;
        mixer.removeEventListener("finished", onFinish);
        if (this._currentIdleAction) {
          this._currentIdleAction.reset();
          motionAction.crossFadeTo(this._currentIdleAction, 0.5, false);
        }
        this._isPlayingMotion = false;
        resolve();
      };
      mixer.addEventListener("finished", onFinish);
    });
  }

  /**
   * 音声を再生し、リップシンクを行う
   */
  public stopSpeak() {
    this._lipSync?.stop();
  }

  public setMuted(muted: boolean) {
    this._lipSync?.setMuted(muted);
  }

  public async speak(buffer: ArrayBuffer, screenplay: Screenplay, onPlayStart?: () => void) {
    this.emoteController?.playEmotion(screenplay.expression);
    await new Promise((resolve) => {
      this._lipSync?.playFromArrayBuffer(buffer, () => {
        resolve(true);
      }, onPlayStart);
    });
  }

  public async speakStream(url: string, screenplay: Screenplay, onPlayStart?: () => void) {
    this.emoteController?.playEmotion(screenplay.expression);
    await new Promise((resolve) => {
      this._lipSync?.playFromStream(url, () => {
        resolve(true);
      }, onPlayStart);
    });
  }

  /**
   * なでなで入力を設定する
   * @param active なでている最中か
   * @param offsetX 頭中心からの手の相対位置（-1〜1, 右が正）
   * @param offsetY 頭中心からの手の相対位置（-1〜1, 下が正）
   */
  public setPatInput(active: boolean, offsetX = 0, offsetY = 0) {
    this._patActive = active;
    if (active) {
      this._patTargetX = offsetX;
      this._patTargetY = offsetY;
    }
  }

  /** なでなで姿勢のブレンド率（0〜1） */
  public get patWeight(): number {
    return this._patWeight;
  }

  /**
   * なでなで中の姿勢をアニメーション結果に上乗せする。
   * 頭を少し下げ、なでる手の左右の動きに合わせて頭を傾けて追従させる。
   * mixer.update() の後、vrm.update() の前に呼ぶこと（正規化ボーンに加算回転を掛ける）。
   */
  private _applyPatPose(delta: number) {
    const target = this._patActive ? 1 : 0;
    // 下げるときはやや速く、戻るときはゆっくり
    const speed = this._patActive ? 6 : 3;
    this._patWeight += (target - this._patWeight) * Math.min(delta * speed, 1);
    if (!this._patActive) {
      this._patTargetX *= Math.max(0, 1 - delta * 3);
      this._patTargetY *= Math.max(0, 1 - delta * 3);
    }
    this._patX += (this._patTargetX - this._patX) * Math.min(delta * 10, 1);
    this._patY += (this._patTargetY - this._patY) * Math.min(delta * 10, 1);

    const w = this._patWeight;
    if (w < 0.001 || !this.vrm) return;
    this._patTime += delta;

    const humanoid = this.vrm.humanoid;
    // うっとりした小さな揺れ
    const bob = Math.sin(this._patTime * 5) * 0.03;
    // 正規化ボーン座標系: モデルは+Z向き。X軸正回転=うつむく、Z軸負回転=画面右へ傾く
    const pose: [Parameters<typeof humanoid.getNormalizedBoneNode>[0], number, number, number][] = [
      ["spine", 0.05, 0, -this._patX * 0.04],
      ["neck", 0.12, this._patX * 0.08, -this._patX * 0.1],
      ["head", 0.22 + this._patY * 0.1 + bob, this._patX * 0.12, -this._patX * 0.28],
    ];
    for (const [bone, pitch, yaw, roll] of pose) {
      const node = humanoid.getNormalizedBoneNode(bone);
      if (!node) continue;
      const saved = this._patSavedQuats.get(node) ?? new THREE.Quaternion();
      saved.copy(node.quaternion);
      this._patSavedQuats.set(node, saved);
      Model._tmpEuler.set(pitch * w, yaw * w, roll * w, "XYZ");
      Model._tmpQuat.setFromEuler(Model._tmpEuler);
      node.quaternion.multiply(Model._tmpQuat);
    }
  }

  public update(delta: number): void {
    if (this._lipSync) {
      const { volume } = this._lipSync.update();
      this.emoteController?.lipSync("aa", volume);
    }

    this.emoteController?.update(delta);
    // 前フレームのなでなで加算回転を元に戻してからアニメーションを適用する
    this._patSavedQuats.forEach((q, node) => node.quaternion.copy(q));
    this._patSavedQuats.clear();
    this.mixer?.update(delta);
    this._applyPatPose(delta);
    this.vrm?.update(delta);
  }
}
