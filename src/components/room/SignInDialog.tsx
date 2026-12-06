import { BlueskyPrompt } from "@/components/blueskyPrompt";
import { Dialog } from "./Dialog";
import type { Lang } from "./types";

type Props = {
  lang: Lang;
  isSignedIn: boolean;
  onSignIn: (handle: string) => Promise<void>;
  onClose: () => void;
};

export function SignInDialog({ lang, isSignedIn, onSignIn, onClose }: Props) {
  return (
    <Dialog title={lang === "ja" ? "サインイン" : "Sign in"} closeLabel={lang === "ja" ? "閉じる" : "Close"} onClose={onClose}>
      <BlueskyPrompt lang={lang} isSignedIn={isSignedIn} onSignIn={onSignIn} />
    </Dialog>
  );
}
