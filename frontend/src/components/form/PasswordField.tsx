import { useId, useState, type ComponentProps } from 'react';
import { TextField } from './TextField';

type PasswordFieldProps = Omit<ComponentProps<typeof TextField>, 'type' | 'trailing'> & {
  showLabel: string;
  hideLabel: string;
};

// A password box with a Show / Hide button, so people can check what they typed on a small keyboard.
export function PasswordField({ showLabel, hideLabel, id, ...props }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <TextField
      {...props}
      id={inputId}
      type={visible ? 'text' : 'password'}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      trailing={
        <button
          type="button"
          aria-controls={inputId}
          aria-pressed={visible}
          onClick={() => setVisible((v) => !v)}
          className="min-h-11 shrink-0 rounded-lg px-4 font-semibold text-primary-700"
        >
          {visible ? hideLabel : showLabel}
        </button>
      }
    />
  );
}
