import { ImageResponse } from "next/og";

export const alt = "Proofroom: AI reads. Code checks. You decide.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const chip = (color: string, border: string) => ({
  display: "flex",
  padding: "12px 20px",
  borderRadius: 14,
  border: `2px solid ${border}`,
  color,
});

// Link preview for Devpost and social posts. Static: generated at build time.
export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#09090b",
          color: "#f5f5f2",
          padding: "72px 80px",
        }}
      >
        <div style={{ display: "flex", fontSize: 36, fontWeight: 700 }}>Proofroom</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 76, fontWeight: 700, letterSpacing: "-0.02em" }}>
            AI reads. Code checks. You decide.
          </div>
          <div style={{ display: "flex", marginTop: 24, fontSize: 34, color: "#a1a3aa", maxWidth: 940 }}>
            Finds the numbers in your data room that disagree, before an investor does.
          </div>
        </div>
        <div style={{ display: "flex", gap: 18, fontSize: 28 }}>
          <div style={chip("#f87171", "rgba(248,113,113,0.55)")}>Deck: €380k ARR</div>
          <div style={chip("#f87171", "rgba(248,113,113,0.55)")}>Update: €504k ARR</div>
          <div style={chip("#34d399", "rgba(52,211,153,0.55)")}>The founder decides</div>
        </div>
      </div>
    ),
    { ...size },
  );
}
