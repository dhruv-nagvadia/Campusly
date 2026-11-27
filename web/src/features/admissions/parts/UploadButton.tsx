import { Upload } from 'lucide-react';
import { useId, useRef } from 'react';
import { Button } from '@/components/ui';
import { checkStudentDoc, STUDENT_DOC_ACCEPT } from '@/domain/students';

interface Props {
  label?: string;
  /** Called with the file when it is a PDF, JPG or PNG up to 5 MB; otherwise `onProblem` gets the message. */
  onFile: (file: File) => void;
  onProblem: (message: string) => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'ghost';
  fullWidth?: boolean;
  /** Names the paper for screen readers, for example "Birth certificate". */
  paper: string;
}

/** A button that opens the phone camera or file picker (images and PDF) and checks the file before sending. */
export function UploadButton({ label = 'Upload', onFile, onProblem, loading, disabled, variant = 'secondary', fullWidth, paper }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  return (
    <>
      <input
        ref={input}
        id={id}
        type="file"
        accept={STUDENT_DOC_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          const problem = checkStudentDoc(file.name, file.size);
          if (problem) onProblem(problem);
          else onFile(file);
        }}
      />
      <Button variant={variant} size="sm" fullWidth={fullWidth} loading={loading} disabled={disabled} iconLeft={<Upload size={14} aria-hidden="true" />} onClick={() => input.current?.click()} aria-label={`${label} ${paper}`}>
        {label}
      </Button>
    </>
  );
}
