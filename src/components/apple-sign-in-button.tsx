import { SignInButton } from '@/components/sign-in-button';

export interface AppleSignInButtonProps {
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
}

/** Web: a regular button that starts Supabase's Apple redirect. iOS uses Apple's own button (.ios.tsx). */
export function AppleSignInButton(props: Readonly<AppleSignInButtonProps>) {
  return <SignInButton label="Continue with Apple" {...props} />;
}
