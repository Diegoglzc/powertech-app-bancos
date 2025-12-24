import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { PasswordStrengthIndicator } from './PasswordStrengthIndicator';
import { z } from 'zod';

const hasConsecutiveSequence = (str: string): boolean => {
  const lowerStr = str.toLowerCase();
  for (let i = 0; i < lowerStr.length - 2; i++) {
    const char1 = lowerStr.charCodeAt(i);
    const char2 = lowerStr.charCodeAt(i + 1);
    const char3 = lowerStr.charCodeAt(i + 2);
    
    if (char2 === char1 + 1 && char3 === char2 + 1) {
      const allLetters = /[a-z]/.test(lowerStr[i]) && /[a-z]/.test(lowerStr[i + 1]) && /[a-z]/.test(lowerStr[i + 2]);
      const allNumbers = /[0-9]/.test(str[i]) && /[0-9]/.test(str[i + 1]) && /[0-9]/.test(str[i + 2]);
      if (allLetters || allNumbers) return true;
    }
    
    if (char2 === char1 - 1 && char3 === char2 - 1) {
      const allLetters = /[a-z]/.test(lowerStr[i]) && /[a-z]/.test(lowerStr[i + 1]) && /[a-z]/.test(lowerStr[i + 2]);
      const allNumbers = /[0-9]/.test(str[i]) && /[0-9]/.test(str[i + 1]) && /[0-9]/.test(str[i + 2]);
      if (allLetters || allNumbers) return true;
    }
  }
  return false;
};

const hasRepeatedCharacters = (str: string): boolean => {
  for (let i = 0; i < str.length - 2; i++) {
    if (str[i] === str[i + 1] && str[i + 1] === str[i + 2]) {
      return true;
    }
  }
  return false;
};

const passwordSchema = z
  .string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .regex(/[a-zA-Z]/, 'La contraseña debe incluir al menos una letra')
  .regex(/[0-9]/, 'La contraseña debe incluir al menos un número')
  .regex(/[!@#$%^&*()_+\-=\[\]{};':"\\|<>?,./`~]/, 'La contraseña debe incluir al menos un carácter especial')
  .refine((val) => !hasConsecutiveSequence(val), {
    message: 'La contraseña no puede contener 3 caracteres consecutivos',
  })
  .refine((val) => !hasRepeatedCharacters(val), {
    message: 'La contraseña no puede contener 3 caracteres repetidos consecutivos',
  });

export function ResetPasswordForm() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    try {
      passwordSchema.parse(password);
    } catch (err) {
      if (err instanceof z.ZodError) {
        setErrors({ password: err.errors[0].message });
        return;
      }
    }

    if (password !== confirmPassword) {
      setErrors({ confirmPassword: 'Las contraseñas no coinciden' });
      return;
    }

    setIsSubmitting(true);

    const { error } = await supabase.auth.updateUser({ password });

    setIsSubmitting(false);

    if (error) {
      toast.error('Error al actualizar la contraseña');
    } else {
      toast.success('Contraseña actualizada correctamente');
      navigate('/');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2 text-center mb-4">
        <h3 className="text-lg font-semibold">Restablecer contraseña</h3>
        <p className="text-sm text-muted-foreground">
          Ingresa tu nueva contraseña.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="new-password">Nueva contraseña</Label>
        <Input
          id="new-password"
          type="password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="input-focus"
        />
        <PasswordStrengthIndicator password={password} />
        {errors.password && <p className="text-sm text-destructive">{errors.password}</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor="confirm-password">Confirmar contraseña</Label>
        <Input
          id="confirm-password"
          type="password"
          placeholder="••••••••"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          className="input-focus"
        />
        {errors.confirmPassword && <p className="text-sm text-destructive">{errors.confirmPassword}</p>}
      </div>

      <Button
        type="submit"
        className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
        disabled={isSubmitting}
      >
        {isSubmitting ? 'Actualizando...' : 'Actualizar contraseña'}
      </Button>
    </form>
  );
}
