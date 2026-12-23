import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { z } from 'zod';
import logo from '@/assets/logo-power-tech.png';
import { PasswordStrengthIndicator } from '@/components/auth/PasswordStrengthIndicator';
import { ForgotPasswordForm } from '@/components/auth/ForgotPasswordForm';
import { ResetPasswordForm } from '@/components/auth/ResetPasswordForm';
import { isEmbedMode } from '@/lib/embedMode';

const loginSchema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(1, 'La contraseña es requerida'),
});

// Password validation helpers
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
  .regex(/[!@#$%^&*()_+\-=\[\]{};':"\\|<>?,./`~]/, 'La contraseña debe incluir al menos un carácter especial (!@#$%^&*()_+-=[]{};\':"|<>?,./`~)')
  .refine((val) => !hasConsecutiveSequence(val), {
    message: 'La contraseña no puede contener 3 caracteres consecutivos (ej: 123, abc)',
  })
  .refine((val) => !hasRepeatedCharacters(val), {
    message: 'La contraseña no puede contener 3 caracteres repetidos consecutivos (ej: aaa, 111)',
  });

const signupSchema = z.object({
  email: z.string().email('Email inválido'),
  password: passwordSchema,
  fullName: z.string().min(2, 'El nombre debe tener al menos 2 caracteres'),
});

export default function Auth() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, signIn, signUp, loading } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Dentro de Odoo no se ofrece crear cuenta: solo iniciar sesión y recuperar contraseña.
  const allowSignup = !isEmbedMode();
  const [activeTab, setActiveTab] = useState('login');
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [showResetPassword, setShowResetPassword] = useState(false);

  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [signupForm, setSignupForm] = useState({ email: '', password: '', fullName: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [registrationPending, setRegistrationPending] = useState(false);

  useEffect(() => {
    // Check if this is a password reset redirect
    const tab = searchParams.get('tab');
    if (tab === 'reset') {
      setShowResetPassword(true);
    }
  }, [searchParams]);

  useEffect(() => {
    if (user && !loading && !showResetPassword) {
      navigate('/');
    }
  }, [user, loading, navigate, showResetPassword]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    try {
      loginSchema.parse(loginForm);
    } catch (err) {
      if (err instanceof z.ZodError) {
        const fieldErrors: Record<string, string> = {};
        err.errors.forEach((error) => {
          if (error.path[0]) {
            fieldErrors[error.path[0] as string] = error.message;
          }
        });
        setErrors(fieldErrors);
        return;
      }
    }

    setIsSubmitting(true);
    const { error } = await signIn(loginForm.email, loginForm.password);
    setIsSubmitting(false);

    if (error) {
      if (error.message.includes('Invalid login credentials')) {
        toast.error('Credenciales inválidas. Verifica tu email y contraseña.');
      } else {
        toast.error(error.message);
      }
    } else {
      toast.success('Sesión iniciada correctamente');
      navigate('/');
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    try {
      signupSchema.parse(signupForm);
    } catch (err) {
      if (err instanceof z.ZodError) {
        const fieldErrors: Record<string, string> = {};
        err.errors.forEach((error) => {
          if (error.path[0]) {
            fieldErrors[error.path[0] as string] = error.message;
          }
        });
        setErrors(fieldErrors);
        return;
      }
    }

    setIsSubmitting(true);
    const { error } = await signUp(signupForm.email, signupForm.password, signupForm.fullName);
    setIsSubmitting(false);

    if (error) {
      if (error.message.includes('User already registered')) {
        toast.error('Este email ya está registrado. Intenta iniciar sesión.');
      } else {
        toast.error(error.message);
      }
    } else {
      setRegistrationPending(true);
      toast.success('Cuenta creada. Un administrador debe aprobar tu acceso.');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-secondary/5 to-primary/5 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center space-y-4">
          <img src={logo} alt="Power Tech" className="h-12 mx-auto" />
          <div>
            <CardTitle className="text-2xl">Sistema Bancario</CardTitle>
            <CardDescription>
              Control de movimientos y flujo de efectivo
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {showResetPassword ? (
            <ResetPasswordForm />
          ) : showForgotPassword ? (
            <ForgotPasswordForm onBack={() => setShowForgotPassword(false)} />
          ) : registrationPending ? (
            <div className="space-y-4 text-center py-6">
              <div className="mx-auto w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
                <svg
                  className="h-8 w-8 text-primary"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
              </div>
              <div className="space-y-2">
                <h3 className="text-lg font-semibold">Registro pendiente de aprobación</h3>
                <p className="text-sm text-muted-foreground">
                  Tu cuenta ha sido creada exitosamente. Un administrador revisará tu solicitud 
                  y recibirás acceso una vez que sea aprobada.
                </p>
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  setRegistrationPending(false);
                  setActiveTab('login');
                  setSignupForm({ email: '', password: '', fullName: '' });
                }}
                className="w-full"
              >
                Volver al inicio de sesión
              </Button>
            </div>
          ) : (
            <Tabs value={allowSignup ? activeTab : 'login'} onValueChange={setActiveTab}>
              {allowSignup && (
                <TabsList className="grid w-full grid-cols-2 mb-6">
                  <TabsTrigger value="login">Iniciar Sesión</TabsTrigger>
                  <TabsTrigger value="signup">Registrarse</TabsTrigger>
                </TabsList>
              )}

              <TabsContent value="login">
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="login-email">Email</Label>
                    <Input
                      id="login-email"
                      type="email"
                      placeholder="tu@email.com"
                      value={loginForm.email}
                      onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                      className="input-focus"
                    />
                    {errors.email && <p className="text-sm text-destructive">{errors.email}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="login-password">Contraseña</Label>
                    <Input
                      id="login-password"
                      type="password"
                      placeholder="••••••••"
                      value={loginForm.password}
                      onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                      className="input-focus"
                    />
                    {errors.password && <p className="text-sm text-destructive">{errors.password}</p>}
                  </div>
                  <Button
                    type="submit"
                    className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? 'Iniciando...' : 'Iniciar Sesión'}
                  </Button>
                  <Button
                    type="button"
                    variant="link"
                    className="w-full text-sm"
                    onClick={() => setShowForgotPassword(true)}
                  >
                    ¿Olvidaste tu contraseña?
                  </Button>
                </form>
              </TabsContent>

              {allowSignup && (
              <TabsContent value="signup">
                <form onSubmit={handleSignup} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="signup-name">Nombre Completo</Label>
                    <Input
                      id="signup-name"
                      type="text"
                      placeholder="Juan Pérez"
                      value={signupForm.fullName}
                      onChange={(e) => setSignupForm({ ...signupForm, fullName: e.target.value })}
                      className="input-focus"
                    />
                    {errors.fullName && <p className="text-sm text-destructive">{errors.fullName}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-email">Email</Label>
                    <Input
                      id="signup-email"
                      type="email"
                      placeholder="tu@email.com"
                      value={signupForm.email}
                      onChange={(e) => setSignupForm({ ...signupForm, email: e.target.value })}
                      className="input-focus"
                    />
                    {errors.email && <p className="text-sm text-destructive">{errors.email}</p>}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signup-password">Contraseña</Label>
                    <Input
                      id="signup-password"
                      type="password"
                      placeholder="••••••••"
                      value={signupForm.password}
                      onChange={(e) => setSignupForm({ ...signupForm, password: e.target.value })}
                      className="input-focus"
                    />
                    <PasswordStrengthIndicator password={signupForm.password} />
                    {errors.password && <p className="text-sm text-destructive">{errors.password}</p>}
                  </div>
                  <Button
                    type="submit"
                    className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? 'Creando cuenta...' : 'Solicitar acceso'}
                  </Button>
                </form>
              </TabsContent>
              )}
            </Tabs>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
