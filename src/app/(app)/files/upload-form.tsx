"use client";

import { useActionState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/app/submit-button";
import { uploadFile } from "./actions";

export function UploadForm() {
  const [state, action] = useActionState(uploadFile, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.error) toast.error(state.error);
    if (state?.ok) {
      toast.success("Uploaded");
      ref.current?.reset();
    }
  }, [state]);
  return (
    <form ref={ref} action={action} className="flex flex-wrap items-center gap-2">
      <Input type="file" name="file" className="max-w-xs" required />
      <select name="visibility" className="bg-background h-8 rounded-lg border px-2 text-sm" defaultValue="private">
        <option value="private">Private (signed URL)</option>
        <option value="public">Public</option>
      </select>
      <SubmitButton>Upload</SubmitButton>
    </form>
  );
}
