import { Button } from '@/components/button';

export interface AppleSignInButtonProps {
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
}

/** Web: a regular button that starts Supabase's Apple redirect. iOS uses Apple's own button (.ios.tsx). */
export function AppleSignInButton(props: Readonly<AppleSignInButtonProps>) {
  return <Button label="Continue with Apple" {...props} />;
}
