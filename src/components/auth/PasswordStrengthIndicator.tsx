import { Check, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PasswordRequirement {
  label: string;
  isMet: boolean;
}

interface PasswordStrengthIndicatorProps {
  password: string;
}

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

export function PasswordStrengthIndicator({ password }: PasswordStrengthIndicatorProps) {
  const requirements: PasswordRequirement[] = [
    {
      label: 'Mínimo 8 caracteres',
      isMet: password.length >= 8,
    },
    {
      label: 'Al menos una letra',
      isMet: /[a-zA-Z]/.test(password),
    },
    {
      label: 'Al menos un número',
      isMet: /[0-9]/.test(password),
    },
    {
      label: 'Al menos un carácter especial (!@#$%^&*...)',
      isMet: /[!@#$%^&*()_+\-=\[\]{};':"\\|<>?,./`~]/.test(password),
    },
    {
      label: 'Sin secuencias consecutivas (123, abc)',
      isMet: password.length > 0 && !hasConsecutiveSequence(password),
    },
    {
      label: 'Sin caracteres repetidos (aaa, 111)',
      isMet: password.length > 0 && !hasRepeatedCharacters(password),
    },
  ];

  const metCount = requirements.filter((r) => r.isMet).length;
  const strengthPercentage = (metCount / requirements.length) * 100;

  const getStrengthColor = () => {
    if (strengthPercentage <= 33) return 'bg-destructive';
    if (strengthPercentage <= 66) return 'bg-yellow-500';
    return 'bg-green-500';
  };

  if (!password) return null;

  return (
    <div className="space-y-3 mt-2">
      <div className="space-y-1">
        <div className="flex justify-between text-xs">
          <span className="text-muted-foreground">Fortaleza de contraseña</span>
          <span className={cn(
            "font-medium",
            strengthPercentage <= 33 && "text-destructive",
            strengthPercentage > 33 && strengthPercentage <= 66 && "text-yellow-600",
            strengthPercentage > 66 && "text-green-600"
          )}>
            {strengthPercentage <= 33 && 'Débil'}
            {strengthPercentage > 33 && strengthPercentage <= 66 && 'Media'}
            {strengthPercentage > 66 && strengthPercentage < 100 && 'Buena'}
            {strengthPercentage === 100 && 'Excelente'}
          </span>
        </div>
        <div className="h-1.5 bg-muted rounded-full overflow-hidden">
          <div
            className={cn("h-full transition-all duration-300", getStrengthColor())}
            style={{ width: `${strengthPercentage}%` }}
          />
        </div>
      </div>

      <ul className="space-y-1">
        {requirements.map((req, index) => (
          <li
            key={index}
            className={cn(
              "flex items-center gap-2 text-xs transition-colors",
              req.isMet ? "text-green-600" : "text-muted-foreground"
            )}
          >
            {req.isMet ? (
              <Check className="h-3 w-3 flex-shrink-0" />
            ) : (
              <X className="h-3 w-3 flex-shrink-0 text-destructive" />
            )}
            {req.label}
          </li>
        ))}
      </ul>
    </div>
  );
}
