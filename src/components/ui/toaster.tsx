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
            {/* Op een aanraakscherm is er geen hover: daar altijd zichtbaar */}
            <ToastClose aria-label="Melding sluiten" className="max-sm:opacity-100 [@media(hover:none)]:opacity-100" />
          </Toast>
        );
      })}
      {/* Op een telefoon boven de keuzeknoppen, zodat kop en knoppen vrij blijven */}
      <ToastViewport className="max-sm:top-auto max-sm:bottom-28" />
    </ToastProvider>
  );
}
