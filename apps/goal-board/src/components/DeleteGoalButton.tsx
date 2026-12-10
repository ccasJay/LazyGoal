import { useRef } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "./ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "./ui/alert-dialog";

/** 永久删除前再次确认；打开确认框后状态变化时也不提交。
 * @example <DeleteGoalButton title={title} disabled={!canDelete} onDelete={remove} />
 */
export function DeleteGoalButton({ title, disabled, busy = false, onDelete}: {
  title: string; disabled: boolean; busy?: boolean; onDelete: () => void;
}) {
  const deleteConfirmationOpen = useRef(false);
  return (
    <AlertDialog onOpenChange={open => { deleteConfirmationOpen.current = open; }}>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="sm" type="button" disabled={disabled}>
          <Trash2 size={14} aria-hidden="true" /> {busy ? "Deleting…" : "Delete goal"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="max-w-[calc(100vw-2rem)] sm:max-w-lg">
        <AlertDialogHeader>
          <AlertDialogTitle className="break-words">Delete {title}?</AlertDialogTitle>
          <AlertDialogDescription>
            This permanently removes this Goal and its saved history from the workspace. You cannot undo this.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction className="destructive-confirm" onClick={() => {
            if (!deleteConfirmationOpen.current || disabled) return;
            deleteConfirmationOpen.current = false;
            onDelete();
          }}>Delete goal</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
