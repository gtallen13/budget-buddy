import { Button } from "@/components/ui/button";

interface FormActionsProps {
  loading?: boolean;
  submitText?: string;
  cancelText?: string;
  onCancel?: () => void;
}

export function FormActions({
  loading = false,
  submitText = "Save",
  cancelText = "Cancel",
  onCancel,
}: FormActionsProps) {
  return (
    <div className="flex justify-end gap-3 pt-6">

      {onCancel && (
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
        >
          {cancelText}
        </Button>
      )}

      <Button
        type="submit"
        disabled={loading}
      >
        {loading ? "Saving..." : submitText}
      </Button>

    </div>
  );
}