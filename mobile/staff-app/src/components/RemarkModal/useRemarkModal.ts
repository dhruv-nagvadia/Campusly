import { useEffect, useState } from 'react';

export const useRemarkModal = (visible: boolean, minLength: number, maxLength: number) => {
  const [remark, setRemark] = useState('');
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (visible) {
      setRemark('');
      setTouched(false);
    }
  }, [visible]);

  const length = remark.trim().length;
  const valid = length >= minLength && length <= maxLength;

  return {
    remark,
    valid,
    counter: `${length} / ${maxLength}`,
    localError: touched && !valid ? `Write ${minLength} to ${maxLength} characters.` : null,
    onChange: (value: string) => {
      setRemark(value);
      setTouched(true);
    },
    onBlur: () => setTouched(true),
  };
};
