import type { ComponentProps, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { cn } from '@/lib/cn';
import { Spinner } from './Spinner';
import styles from './Button.module.css';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dangerSoft';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface CommonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  loading?: boolean;
  iconLeft?: ReactNode;
  iconRight?: ReactNode;
}

function classes({ variant = 'primary', size = 'md', fullWidth, loading, disabled }: CommonProps & { disabled?: boolean }) {
  return cn(styles.button, styles[variant], styles[size], fullWidth && styles.fullWidth, loading && styles.loading, disabled && styles.disabled);
}

function Content({ loading, iconLeft, iconRight, children }: CommonProps & { children?: ReactNode }) {
  return (
    <>
      {loading ? <Spinner size="sm" /> : iconLeft}
      {children}
      {!loading && iconRight}
    </>
  );
}

export type ButtonProps = CommonProps & ComponentProps<'button'>;

/** Primary action control. `loading` keeps the label and blocks repeat clicks. */
export function Button({ variant, size, fullWidth, loading, iconLeft, iconRight, className, children, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      className={cn(classes({ variant, size, fullWidth, loading, disabled }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      <Content loading={loading} iconLeft={iconLeft} iconRight={iconRight}>
        {children}
      </Content>
    </button>
  );
}

export type ButtonLinkProps = CommonProps & LinkProps;

/** A router link that looks like a button (navigation, not an action). */
export function ButtonLink({ variant, size, fullWidth, iconLeft, iconRight, className, children, ...rest }: ButtonLinkProps) {
  return (
    <Link {...rest} className={cn(classes({ variant, size, fullWidth }), className)}>
      <Content iconLeft={iconLeft} iconRight={iconRight}>
        {children}
      </Content>
    </Link>
  );
}

export type IconButtonProps = Omit<ComponentProps<'button'>, 'children'> & {
  /** Required: icon-only buttons need an accessible name. */
  label: string;
  icon: ReactNode;
  variant?: 'secondary' | 'ghost';
  size?: ButtonSize;
};

export function IconButton({ label, icon, variant = 'ghost', size = 'md', className, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button {...rest} type={type} aria-label={label} title={label} className={cn(styles.button, styles.icon, styles[variant], styles[size], className)}>
      {icon}
    </button>
  );
}
