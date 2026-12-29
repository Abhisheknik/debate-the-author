import { ImageResponse } from "next/og";

export const alt = "Debate the Author — Active Recall Voice Debate powered by Sarvam AI";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          backgroundColor: "#F5F0E6",
          backgroundImage:
            "radial-gradient(rgba(68, 64, 60, 0.12) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
          color: "#1C1917",
          fontFamily: "Georgia, serif",
          border: "14px solid #EAE4D7",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <div
              style={{
                width: "48px",
                height: "48px",
                borderRadius: "12px",
                backgroundColor: "#1C1917",
                color: "#F5F0E6",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "26px",
              }}
            >
              📖
            </div>
            <span
              style={{
                fontSize: "28px",
                fontWeight: 600,
                letterSpacing: "-0.02em",
              }}
            >
              Debate the Author
            </span>
          </div>

          <div
            style={{
              display: "flex",
              padding: "8px 18px",
              borderRadius: "999px",
              border: "1.5px solid #D6CEC0",
              backgroundColor: "#FFFDF8",
              fontSize: "18px",
              fontFamily: "system-ui, sans-serif",
              fontWeight: 600,
              color: "#B45309",
              letterSpacing: "0.06em",
            }}
          >
            SARVAM AI · READ MORE BOOKS
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: "66px",
              lineHeight: 1.08,
              fontWeight: 500,
              letterSpacing: "-0.03em",
              maxWidth: "960px",
            }}
          >
            <span>Don&apos;t just summarize books.</span>
            <span style={{ fontStyle: "italic", color: "#B45309" }}>
              Debate the Author.
            </span>
          </div>

          <div
            style={{
              fontSize: "26px",
              lineHeight: 1.4,
              color: "#57534E",
              fontFamily: "system-ui, sans-serif",
              maxWidth: "900px",
            }}
          >
            Snap any book page or search a title. Defend what you learned out
            loud in 3 voice turns and see the exact quote you missed.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontFamily: "system-ui, sans-serif",
            fontSize: "20px",
          }}
        >
          <div style={{ display: "flex", gap: "14px" }}>
            <span
              style={{
                padding: "10px 20px",
                borderRadius: "12px",
                backgroundColor: "#FFFDF8",
                border: "1.5px solid #DDD5C6",
                fontWeight: 600,
              }}
            >
              10 Indian Languages
            </span>
            <span
              style={{
                padding: "10px 20px",
                borderRadius: "12px",
                backgroundColor: "#FFFDF8",
                border: "1.5px solid #DDD5C6",
                fontWeight: 600,
              }}
            >
              7 Sarvam AI Products
            </span>
            <span
              style={{
                padding: "10px 20px",
                borderRadius: "12px",
                backgroundColor: "#1C1917",
                color: "#F5F0E6",
                fontWeight: 600,
              }}
            >
              No Login · 5 Free Debates
            </span>
          </div>

          <span style={{ color: "#78716C", fontSize: "19px" }}>
            debate-the-author.vercel.app
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
