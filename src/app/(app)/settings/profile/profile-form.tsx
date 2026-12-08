"use client";

import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/app/submit-button";
import { updateProfile } from "./actions";

export function ProfileForm({ user }: { user: { name: string; email: string; image?: string | null } }) {
  const [state, action] = useActionState(updateProfile, null);
  useEffect(() => {
    if (state?.error) toast.error(state.error);
    if (state?.ok) toast.success("Profile updated");
  }, [state]);

  return (
    <form action={action} className="space-y-6">
      <div className="flex items-center gap-4">
        <Avatar className="size-16">
          {user.image && <AvatarImage src={user.image} alt={user.name} />}
          <AvatarFallback>{user.name.slice(0, 2).toUpperCase()}</AvatarFallback>
        </Avatar>
        <div className="space-y-2">
          <Label htmlFor="avatar">Avatar</Label>
          <Input id="avatar" name="avatar" type="file" accept="image/png,image/jpeg,image/gif,image/webp" />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="name">Name</Label>
        <Input id="name" name="name" defaultValue={user.name} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" value={user.email} disabled />
      </div>
      <SubmitButton>Save changes</SubmitButton>
    </form>
  );
}
