import { useToast } from "@/hooks/use-toast";
import { Toast, ToastClose, ToastDescription, ToastProvider, ToastTitle, ToastViewport } from "@/components/ui/toast";

export function Toaster() {
  const { toasts } = useToast();

  return (
    <ToastProvider>
      {toasts.map(function ({ id, title, description, action, ...props }) {
        return (
          <Toast key={id} {...props}>
            <div className="grid gap-1">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && <ToastDescription>{description}</ToastDescription>}
            </div>
            {action}
            <ToastClose aria-label="Melding sluiten" />
          </Toast>
        );
      })}
      {/* Op een telefoon boven de keuzeknoppen, zodat kop en knoppen vrij blijven */}
      <ToastViewport className="max-sm:top-auto max-sm:bottom-28" />
    </ToastProvider>
  );
}
