import { CheckCircle, Circle } from "lucide-react";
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

  const getUrgencyLevel = (step: TimelineStep) => {
    if (step.completed || !step.daysInProgress) return "normal";
    if (step.daysInProgress >= 7) return "critical";
    if (step.daysInProgress >= 3) return "warning";
    return "normal";
  };

  const getNodeColor = (step: TimelineStep, index: number) => {
    if (disabled) return "text-muted-foreground border-muted";
    
    if (percentage === 100 && step.completed) return "text-accent border-accent bg-accent/10";
    
    if (colorScheme === "yellow") return step.completed ? "text-warning border-warning bg-warning/10" : "text-muted-foreground border-muted";
    if (colorScheme === "red") return step.completed ? "text-destructive border-destructive bg-destructive/10" : "text-muted-foreground border-muted";
    if (colorScheme === "green") return step.completed ? "text-accent border-accent bg-accent/10" : "text-muted-foreground border-muted";
    
    if (!step.completed) {
      const urgency = getUrgencyLevel(step);
      if (urgency === "critical") return "text-destructive border-destructive bg-destructive/20 border-2";
      if (urgency === "warning") return "text-warning border-warning bg-warning/20 border-2";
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

      <div className="flex items-center py-8">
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
                  "w-14 h-14 rounded-full flex items-center justify-center border-2",
                  getNodeColor(step, index),
                  step.isClickable && !disabled && "cursor-pointer hover:opacity-80"
                )}
                  onClick={() => step.isClickable && !disabled && step.onClick?.()}
                >
                  {step.completed ? (
                    <CheckCircle className="h-7 w-7" />
                  ) : (
                    <Circle className="h-7 w-7" />
                  )}
                  {!step.completed && step.daysInProgress && step.daysInProgress >= 3 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 bg-destructive rounded-full animate-pulse" />
                  )}
                </div>

                {/* Step label */}
                <div className="absolute -bottom-10 flex flex-col items-center whitespace-nowrap">
                  <span className="text-sm font-medium">
                    {step.label}
                  </span>
                  <span className={cn(
                    "text-xs",
                    !step.completed && step.daysInProgress && step.daysInProgress > 0 ? (
                      getUrgencyLevel(step) === "critical" ? "text-destructive font-bold" :
                      getUrgencyLevel(step) === "warning" ? "text-warning font-semibold" :
                      "text-muted-foreground"
                    ) : "opacity-0"
                  )}>
                    {!step.completed && step.daysInProgress && step.daysInProgress > 0 ? `${step.daysInProgress}d` : '\u00A0'}
                  </span>
                </div>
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
    </div>
  );
}
