import { useState, useEffect } from 'react';
import { CobranzaLayout } from '@/components/layout/CobranzaLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Mail, Save, Info } from 'lucide-react';
import { useCollectionEmailTemplates, TEMPLATE_LABELS } from '@/hooks/useCollectionEmailTemplates';
import { useAuth } from '@/contexts/AuthContext';
import { Navigate } from 'react-router-dom';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';

export default function PlantillasCorreo() {
  const { isAdmin } = useAuth();
  const { templates, isLoading, updateTemplate, isUpdating } = useCollectionEmailTemplates();
  
  const [editedTemplates, setEditedTemplates] = useState<Record<string, { subject: string; body: string }>>({});

  // Initialize edited templates from fetched data
  useEffect(() => {
    if (templates.length > 0) {
      const initial: Record<string, { subject: string; body: string }> = {};
      templates.forEach((t) => {
        initial[t.template_type] = { subject: t.subject, body: t.body };
      });
      setEditedTemplates(initial);
    }
  }, [templates]);

  // Redirect non-admins
  if (!isAdmin) {
    return <Navigate to="/cobranza/dashboard" replace />;
  }

  const handleSave = (templateType: string) => {
    const template = templates.find(t => t.template_type === templateType);
    const edited = editedTemplates[templateType];
    if (template && edited) {
      updateTemplate({ id: template.id, subject: edited.subject, body: edited.body });
    }
  };

  const updateField = (templateType: string, field: 'subject' | 'body', value: string) => {
    setEditedTemplates(prev => ({
      ...prev,
      [templateType]: {
        ...prev[templateType],
        [field]: value,
      },
    }));
  };

  if (isLoading) {
    return (
      <CobranzaLayout title="Plantillas de Correo" subtitle="Personaliza los mensajes automáticos">
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
        </div>
      </CobranzaLayout>
    );
  }

  return (
    <CobranzaLayout title="Plantillas de Correo" subtitle="Personaliza los mensajes automáticos">
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="p-2 bg-primary/10 rounded-lg">
                <Mail className="h-5 w-5 text-primary" />
              </div>
              <div>
                <CardTitle>Plantillas de Correo</CardTitle>
                <CardDescription>
                  Personaliza los mensajes automáticos que se envían desde el sistema
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <Accordion type="single" collapsible className="w-full">
              {templates.map((template) => {
                const labelInfo = TEMPLATE_LABELS[template.template_type];
                const edited = editedTemplates[template.template_type] || { subject: template.subject, body: template.body };
                
                return (
                  <AccordionItem key={template.id} value={template.template_type}>
                    <AccordionTrigger className="hover:no-underline">
                      <div className="flex items-center gap-3 text-left">
                        <span className="font-medium">{labelInfo?.title || template.template_type}</span>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent className="space-y-4 pt-4">
                      <p className="text-sm text-muted-foreground">
                        {labelInfo?.description}
                      </p>
                      
                      <div className="flex items-center gap-2 flex-wrap">
                        <Info className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm text-muted-foreground">Variables disponibles:</span>
                        {labelInfo?.placeholders.map((placeholder) => (
                          <Badge key={placeholder} variant="outline" className="text-xs">
                            {placeholder}
                          </Badge>
                        ))}
                      </div>
                      
                      <div className="space-y-2">
                        <Label>Asunto del correo</Label>
                        <Input
                          value={edited.subject}
                          onChange={(e) => updateField(template.template_type, 'subject', e.target.value)}
                          placeholder="Asunto del correo"
                        />
                      </div>
                      
                      <div className="space-y-2">
                        <Label>Cuerpo del mensaje</Label>
                        <Textarea
                          value={edited.body}
                          onChange={(e) => updateField(template.template_type, 'body', e.target.value)}
                          placeholder="Contenido del correo"
                          className="min-h-[150px] font-mono text-sm"
                        />
                      </div>
                      
                      <Button 
                        onClick={() => handleSave(template.template_type)}
                        disabled={isUpdating}
                        className="mt-2"
                      >
                        <Save className="h-4 w-4 mr-2" />
                        Guardar Plantilla
                      </Button>
                    </AccordionContent>
                  </AccordionItem>
                );
              })}
            </Accordion>
          </CardContent>
        </Card>
      </div>
    </CobranzaLayout>
  );
}
