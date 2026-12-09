import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { file } from "@/db/schema";
import { requireTeam } from "@/auth/session";
import { storage } from "@/kit/storage";
import { PageHeader } from "@/components/app/page-header";
import { LiveRefresh } from "@/components/realtime/live-refresh";
import { realtime } from "@/kit/realtime";
import { SubmitButton } from "@/components/app/submit-button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { deleteFile } from "./actions";
import { UploadForm } from "./upload-form";

export const metadata: Metadata = { title: "Files" };

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 ** 2).toFixed(1)} MB`;
}

export default async function FilesPage() {
  const { team } = await requireTeam();
  const rows = await db.select().from(file).where(eq(file.organizationId, team.id)).orderBy(desc(file.createdAt));
  const files = await Promise.all(
    rows.map(async (f) => ({
      ...f,
      url: f.visibility === "public" ? storage.url(f.path) : await storage.temporaryUrl(f.path, 600),
    })),
  );

  return (
    <>
      <PageHeader title="Files" description="Team files stored on the configured storage disk (local or S3)." />
      <LiveRefresh channel={realtime.team(team.id)} events={["file.uploaded", "file.deleted"]} />
      <Card className="mb-6 p-4">
        <UploadForm />
      </Card>
      <Card className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Size</TableHead>
              <TableHead>Visibility</TableHead>
              <TableHead>Uploaded</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {files.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground py-8 text-center">
                  No files yet.
                </TableCell>
              </TableRow>
            )}
            {files.map((f) => (
              <TableRow key={f.id}>
                <TableCell>
                  <a href={f.url} target="_blank" rel="noreferrer" className="font-medium hover:underline">
                    {f.name}
                  </a>
                </TableCell>
                <TableCell>{formatBytes(f.size)}</TableCell>
                <TableCell>
                  <Badge variant={f.visibility === "public" ? "default" : "secondary"}>{f.visibility}</Badge>
                </TableCell>
                <TableCell className="text-muted-foreground">{f.createdAt.toLocaleDateString()}</TableCell>
                <TableCell className="text-right">
                  <form action={deleteFile.bind(null, f.id)}>
                    <SubmitButton variant="ghost" size="sm">
                      Delete
                    </SubmitButton>
                  </form>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </>
  );
}
