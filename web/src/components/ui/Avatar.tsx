import { cn } from '@/lib/cn';
import { initialsOf } from '@/lib/format';
import styles from './Avatar.module.css';

interface AvatarProps {
  /** Full name. Initials are always derived from the name, never typed in. */
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function Avatar({ name, size = 'md', className }: AvatarProps) {
  return (
    <span className={cn(styles.avatar, styles[size], className)} role="img" aria-label={name}>
      <span aria-hidden="true">{initialsOf(name)}</span>
    </span>
  );
}
