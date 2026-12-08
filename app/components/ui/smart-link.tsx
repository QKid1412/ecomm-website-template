import Link from 'next/link';

/**
 * A link the store owner chose in Settings: a path on this site uses client navigation; an
 * https:// address opens normally, without passing this page as the referrer's opener.
 */
export function SmartLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
}) {
  if (href.startsWith('/')) {
    return (
      <Link href={href} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} className={className} rel="noopener noreferrer">
      {children}
    </a>
  );
}
