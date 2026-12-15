import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface BackToAppSelectorButtonProps {
  className?: string;
}

export function BackToAppSelectorButton({ className }: BackToAppSelectorButtonProps) {
  return (
    <Button
      asChild
      variant="ghost"
      size="sm"
      className={cn("shrink-0 lg:hidden", className)}
    >
      <Link to="/" aria-label="Cambiar aplicación">
        <ArrowLeft className="h-4 w-4" />
        <span className="hidden sm:inline">Cambiar aplicación</span>
      </Link>
    </Button>
  );
}
