import { CheckCircle, Circle, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

interface TimelineStep {
  label: string;
  completed: boolean;
  onClick?: () => void;
  isClickable?: boolean;
  daysInProgress?: number;
}

interface InvoiceTimelineProps {
  steps: TimelineStep[];
  title: string;
  showPercentage?: boolean;
  disabled?: boolean;
  colorScheme?: "default" | "yellow" | "red" | "green";
}

export function InvoiceTimeline({ 
  steps, 
  title, 
  showPercentage = false, 
  disabled = false,
  colorScheme = "default" 
}: InvoiceTimelineProps) {
  const completedSteps = steps.filter(s => s.completed).length;
  const totalSteps = steps.length;
  const percentage = totalSteps > 0 ? (completedSteps / totalSteps) * 100 : 0;

  // Find the step with daysInProgress for the alert
  const pendingStepWithDays = steps.find(s => !s.completed && s.daysInProgress !== undefined);
  const daysInProgress = pendingStepWithDays?.daysInProgress || 0;
  const isCritical = daysInProgress >= 7;
  const isWarning = daysInProgress >= 3 && daysInProgress < 7;

  const getLineColor = (index: number) => {
    if (disabled) return "bg-muted";
    
    const isCompleted = steps[index].completed;
    
    if (percentage === 100 && isCompleted) return "bg-accent";
    
    if (colorScheme === "yellow") return isCompleted ? "bg-warning" : "bg-muted";
    if (colorScheme === "red") return isCompleted ? "bg-destructive" : "bg-muted";
    if (colorScheme === "green") return isCompleted ? "bg-accent" : "bg-muted";
    
    if (!isCompleted) return "bg-muted";
    
    const progressPercentage = ((index + 1) / totalSteps) * 100;
    if (progressPercentage <= 33) return "bg-destructive";
    if (progressPercentage <= 66) return "bg-warning";
    return "bg-accent";
  };

  const getNodeColor = (step: TimelineStep, index: number) => {
    if (disabled) return "text-muted-foreground border-muted";
    
    if (percentage === 100 && step.completed) return "text-accent border-accent bg-accent/10";
    
    if (colorScheme === "yellow") return step.completed ? "text-warning border-warning bg-warning/10" : "text-muted-foreground border-muted";
    if (colorScheme === "red") return step.completed ? "text-destructive border-destructive bg-destructive/10" : "text-muted-foreground border-muted";
    if (colorScheme === "green") return step.completed ? "text-accent border-accent bg-accent/10" : "text-muted-foreground border-muted";
    
    if (!step.completed) {
      if (step.daysInProgress !== undefined && step.daysInProgress >= 7) return "text-destructive border-destructive bg-destructive/20 border-2";
      if (step.daysInProgress !== undefined && step.daysInProgress >= 3) return "text-warning border-warning bg-warning/20 border-2";
      return "text-muted-foreground border-muted";
    }
    
    const progressPercentage = ((index + 1) / totalSteps) * 100;
    if (progressPercentage <= 33) return "text-destructive border-destructive bg-destructive/10";
    if (progressPercentage <= 66) return "text-warning border-warning bg-warning/10";
    return "text-accent border-accent bg-accent/10";
  };

  const getPercentageColor = () => {
    if (disabled) return "text-muted-foreground";
    
    if (percentage === 100) return "text-accent";
    
    if (colorScheme === "yellow") return "text-warning";
    if (colorScheme === "red") return "text-destructive";
    if (colorScheme === "green") return "text-accent";
    
    if (percentage <= 33) return "text-destructive";
    if (percentage <= 66) return "text-warning";
    return "text-accent";
  };

  return (
    <div className="space-y-4">
      <h3 className="text-xl font-semibold">{title}</h3>

      <div className="flex items-center pt-4 pb-16">
        {/* Steps container - centered */}
        <div className="flex-1 flex items-center justify-center">
          {steps.map((step, index) => (
            <div key={index} className="flex items-center">
              {/* Connecting line to the left (only for steps after the first) */}
              {index > 0 && (
                <div 
                  className={cn(
                    "h-0.5 w-32 sm:w-40 md:w-52 lg:w-64",
                    getLineColor(index - 1)
                  )}
                />
              )}

              {/* Step node */}
              <div className="relative flex flex-col items-center">
                <div className={cn(
                  "w-14 h-14 rounded-full flex items-center justify-center border-2 transition-all",
                  getNodeColor(step, index),
                  step.isClickable && !disabled && "cursor-pointer hover:opacity-80",
                  // Add pulse animation for critical steps
                  !step.completed && step.daysInProgress !== undefined && step.daysInProgress >= 7 && "animate-pulse"
                )}
                  onClick={() => step.isClickable && !disabled && step.onClick?.()}
                >
                  {step.completed ? (
                    <CheckCircle className="h-7 w-7" />
                  ) : (
                    <Circle className="h-7 w-7" />
                  )}
                </div>

                {/* Step label */}
                <span className="absolute -bottom-8 text-sm font-medium whitespace-nowrap">
                  {step.label}
                </span>
              </div>
            </div>
          ))}
        </div>
        
        {/* Percentage on the right */}
        {showPercentage && (
          <span className={cn("text-4xl font-bold ml-8", getPercentageColor())}>
            {Math.round(percentage)}%
          </span>
        )}
      </div>

      {/* Days counter alert - shown below the timeline when there's a pending step with days */}
      {pendingStepWithDays && daysInProgress > 0 && (
        <div className={cn(
          "flex items-center justify-center gap-2 py-3 px-4 rounded-lg transition-all mt-2",
          isCritical 
            ? "bg-destructive/10 border border-destructive animate-pulse" 
            : isWarning 
              ? "bg-warning/10 border border-warning"
              : "bg-muted border border-border"
        )}>
          {isCritical && (
            <AlertTriangle className="h-5 w-5 text-destructive animate-bounce" />
          )}
          <span className={cn(
            "text-sm font-medium",
            isCritical 
              ? "text-destructive" 
              : isWarning 
                ? "text-warning" 
                : "text-muted-foreground"
          )}>
            {isCritical 
              ? `¡Atención! ${daysInProgress} días en ${pendingStepWithDays.label}` 
              : `${daysInProgress} días en ${pendingStepWithDays.label}`
            }
          </span>
          {isCritical && (
            <AlertTriangle className="h-5 w-5 text-destructive animate-bounce" />
          )}
        </div>
      )}
    </div>
  );
}
