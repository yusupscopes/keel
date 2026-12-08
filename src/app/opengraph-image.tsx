import { ImageResponse } from "next/og";
import { site } from "@/config/site";

export const alt = site.name;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: 80,
          background: "linear-gradient(135deg, #0a0a0a 0%, #262626 100%)",
          color: "white",
        }}
      >
        <div style={{ fontSize: 36, opacity: 0.7 }}>{site.name}</div>
        <div style={{ fontSize: 68, fontWeight: 700, marginTop: 20, lineHeight: 1.1 }}>
          Ship your SaaS with batteries included
        </div>
      </div>
    ),
    size,
  );
}
