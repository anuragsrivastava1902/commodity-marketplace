import { Link, type LinkProps } from 'react-router-dom';
import { buttonClasses, type ButtonVariant } from './buttonStyles';

type ButtonLinkProps = LinkProps & { variant?: ButtonVariant };

// A link that looks like a button. Use it to go to another page.
export function ButtonLink({ variant = 'primary', className = '', ...props }: ButtonLinkProps) {
  return <Link className={buttonClasses(variant, className)} {...props} />;
}
