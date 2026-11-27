import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import styles from './Form.module.css';

/** Vertical form layout with consistent spacing. Pass `onSubmit` from react-hook-form's handleSubmit. */
export function Form({ className, ...rest }: ComponentProps<'form'>) {
  return <form noValidate {...rest} className={cn(styles.form, className)} />;
}
