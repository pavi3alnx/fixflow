import { forwardRef, useState, type InputHTMLAttributes } from 'react';
import { EyeOff } from 'lucide-react';
import lock from '../../assets/login-imgContainer1.svg';
import eye from '../../assets/login-imgContainer2.svg';
import { cn } from '../../lib/utils';
export const Input = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement>
>(function Input({ className, ...props }, ref) {
  return <input ref={ref} className={cn('input', className)} {...props} />;
});
export const PasswordInput = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement>
>(function PasswordInput(props, ref) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="input-wrap">
      <img src={lock} className="input-icon" alt="" width="18" height="18" />
      <Input
        {...props}
        ref={ref}
        type={visible ? 'text' : 'password'}
        className="with-icon password-input"
      />
      <button
        type="button"
        className="password-toggle"
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        onClick={() => setVisible(!visible)}
      >
        {visible ? (
          <EyeOff size={20} />
        ) : (
          <img src={eye} width="20" height="20" alt="" />
        )}
      </button>
    </div>
  );
});
