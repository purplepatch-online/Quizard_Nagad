# Quizard Gamified Design System: Claymorphism Everywhere (DESIGN_SYSTEM.md)

> **Authority Level:** MANDATORY DESIGN STANDARD FOR ALL AI CODING AGENTS & DEVELOPERS  
> **Core Aesthetic:** Educational Gamified Arcade Esports with Tactile Claymorphism  
> **Repository:** `quizard-nextjs-frontend`

---

## 1. Brand Identity & Aesthetic: The Claymorphism Standard

The Quizard Design System establishes a tactile, 3D, gamified **Claymorphism** aesthetic tailored for modern mobile-first web applications. It transforms flat, cold UI into an engaging, buoyant, dough-like arcade environment.

### 🌟 Core Principles:
1. **Puffy 3D Curvature**: High border radii (`rounded-2xl` to `rounded-3xl` / `rounded-[28px]`) give cards and buttons a friendly, inflated silhouette.
2. **Dual-Shadow Illumination Architecture**:
   - **Outer Floating Shadow**: Soft, colored drop shadow providing elevation above the canvas.
   - **Signature Dual Inset Shadows (The Clay Highlight)**:
     - *Top-Left Inset*: Soft white/light specular highlight (`inset 0 2px 5px rgba(255, 255, 255, ...)`), creating the rounded balloon-like curvature of physical clay.
     - *Bottom-Right Inset*: Deep shade bevel (`inset 0 -3px 8px rgba(0, 0, 0, ...)`), grounding the 3D volume.
3. **Tactile Squishy Press Physics**:
   - Every clay button physically compresses on tap: `active:translate-y-[2px] active:scale-[0.985]`.
   - The outer drop shadow flattens while the internal inset depression deepens, mimicking real modeling clay.
4. **Sunken Clay Inset Slots (`clay-inset`)**:
   - Metric chips, counters, and docks are sculpted directly into the card body as recessed cavities.
5. **Vibrant Gamified Colorways**:
   - Saturated arcade purples, molten gold/amber medallions, emerald victory badges, and ruby alert chips.
   - **Flat 1px hairline wireframes and lifeless rectangles are strictly forbidden.**

---

## 2. Claymorphism Token Specifications

```yaml
claymorphism:
  cards:
    white:
      background: "#ffffff"
      border: "1px solid rgba(255, 255, 255, 0.9)"
      border_radius: "28px"
      outer_shadow: "0 16px 36px -6px rgba(45, 27, 105, 0.08), 0 6px 14px -2px rgba(45, 27, 105, 0.04)"
      inset_top: "inset 0 3px 6px rgba(255, 255, 255, 1)"
      inset_bottom: "inset 0 -3px 6px rgba(20, 10, 45, 0.06)"
    dark_vault:
      background: "linear-gradient(145deg, #241147 0%, #15062e 100%)"
      border: "1px solid rgba(168, 85, 247, 0.22)"
      border_radius: "28px"
      outer_shadow: "0 22px 45px -10px rgba(10, 2, 28, 0.75), 0 8px 18px -4px rgba(10, 2, 28, 0.5)"
      inset_top: "inset 0 2px 5px rgba(255, 255, 255, 0.28)"
      inset_bottom: "inset 0 -4px 10px rgba(0, 0, 0, 0.65)"
    gold_medallion:
      background: "linear-gradient(135deg, #fbbf24 0%, #f59e0b 55%, #d97706 100%)"
      border: "1px solid rgba(255, 255, 255, 0.45)"
      border_radius: "24px"
      outer_shadow: "0 14px 28px -4px rgba(217, 119, 6, 0.45)"
      inset_top: "inset 0 2px 4px rgba(255, 255, 255, 0.75)"
      inset_bottom: "inset 0 -4px 7px rgba(146, 64, 14, 0.55)"
    purple_card:
      background: "linear-gradient(135deg, #8b5cf6 0%, #7c3aed 50%, #6d28d9 100%)"
      border: "1px solid rgba(255, 255, 255, 0.3)"
      border_radius: "24px"
      outer_shadow: "0 14px 28px -4px rgba(109, 40, 217, 0.45)"
      inset_top: "inset 0 2px 4px rgba(255, 255, 255, 0.5)"
      inset_bottom: "inset 0 -4px 7px rgba(76, 29, 149, 0.6)"
    subtle_panel:
      background: "#f8fafc"
      border: "1px solid rgba(226, 232, 240, 0.8)"
      border_radius: "20px"
      outer_shadow: "0 8px 18px -4px rgba(15, 23, 42, 0.05)"
      inset_top: "inset 0 2px 4px rgba(255, 255, 255, 0.9)"
      inset_bottom: "inset 0 -2px 4px rgba(0, 0, 0, 0.04)"

  buttons:
    squish_active: "translateY(2px) scale(0.985)"
    border_radius: "20px"
    font_weight: "800"
    purple:
      background: "linear-gradient(145deg, #8b5cf6 0%, #6d28d9 100%)"
      outer_shadow: "0 10px 22px -3px rgba(109, 40, 217, 0.45)"
      inset_highlight: "inset 0 2px 4px rgba(255, 255, 255, 0.45)"
      inset_depth: "inset 0 -3px 6px rgba(46, 16, 101, 0.55)"
    gold:
      background: "linear-gradient(145deg, #fbbf24 0%, #f59e0b 55%, #d97706 100%)"
      outer_shadow: "0 10px 22px -3px rgba(217, 119, 6, 0.45)"
      inset_highlight: "inset 0 2px 4px rgba(255, 255, 255, 0.75)"
      inset_depth: "inset 0 -3px 6px rgba(146, 64, 14, 0.6)"
    emerald:
      background: "linear-gradient(145deg, #10b981 0%, #059669 100%)"
      outer_shadow: "0 10px 22px -3px rgba(5, 150, 105, 0.45)"
      inset_highlight: "inset 0 2px 4px rgba(255, 255, 255, 0.45)"
      inset_depth: "inset 0 -3px 6px rgba(4, 120, 87, 0.55)"
    white:
      background: "#ffffff"
      outer_shadow: "0 8px 18px -2px rgba(30, 27, 75, 0.1)"
      inset_highlight: "inset 0 2px 3px rgba(255, 255, 255, 1)"
      inset_depth: "inset 0 -2px 5px rgba(0, 0, 0, 0.08)"

  sunken_slots:
    dark:
      background: "rgba(0, 0, 0, 0.28)"
      border: "1px solid rgba(255, 255, 255, 0.05)"
      border_radius: "18px"
      inner_shadow: "inset 0 3px 6px rgba(0, 0, 0, 0.5), inset 0 -1px 2px rgba(255, 255, 255, 0.12)"
    light:
      background: "#f1f4f9"
      border: "1px solid rgba(255, 255, 255, 0.6)"
      border_radius: "18px"
      inner_shadow: "inset 0 3px 6px rgba(0, 0, 0, 0.08), inset 0 -1px 2px rgba(255, 255, 255, 0.9)"

  tabs:
    track:
      background: "#e8ebf5"
      border_radius: "22px"
      inner_shadow: "inset 0 3px 6px rgba(0, 0, 0, 0.08), inset 0 -1px 2px rgba(255, 255, 255, 0.9)"
    active_pill:
      background: "#ffffff"
      border_radius: "18px"
      outer_shadow: "0 6px 14px -2px rgba(45, 27, 105, 0.14)"
      inset_highlight: "inset 0 2px 3px rgba(255, 255, 255, 1)"
      inset_depth: "inset 0 -2px 4px rgba(0, 0, 0, 0.05)"
```

---

## 3. Color Tokens
```yaml
colors:
  primary:
    deep_purple: "#2D1B69"
    midnight_violet: "#1C0461"
    neon_purple: "#7C3AED"
    light_lavender: "#E1D6FF"
  accent:
    gold_crown: "#FFD700"
    amber_glow: "#FFAA00"
    rose_pink: "#D80050"
    emerald_green: "#00D95F"
    cyan_spark: "#009BD6"
  surface:
    canvas_bg: "#f5f6fa"
    card_clay_white: "#FFFFFF"
    vault_dark_clay: "#180838"
    row_user_highlight: "#C3AEFF"
  text:
    primary_dark: "#1e1b4b"
    secondary_gray: "#64748b"
    on_dark: "#FFFFFF"
    on_gold: "#3b1902"
```

---

## 4. Typography Tokens
```yaml
typography:
  font_family: "var(--font-noto-bengali), 'Plus Jakarta Sans', sans-serif"
  sizes:
    title_xl: "24px"   # Primary screen & balance headers
    title_lg: "18px"   # Card titles & podium ranks
    body_md: "14px"    # Primary labels & list items
    caption_sm: "12px" # Secondary helper text & chips
    micro_xs: "10px"   # Status indicators & small badges
  weights:
    regular: "400"
    medium: "500"
    semibold: "600"
    bold: "700"
    black: "900"
```

---

## 5. Standard Component Implementation Examples

### Clay Card
```jsx
import { Card } from "@/components/ui/card";

// Puffy White Clay Card
<Card variant="clayWhite" className="p-6 rounded-[28px]">
  <h3>Card Title</h3>
</Card>

// VIP Dark Clay Vault
<Card variant="clayDark" className="p-5 rounded-[28px]">
  <h3>VIP Balance</h3>
</Card>
```

### Clay Button
```jsx
import { Button } from "@/components/ui/button";

// Primary Action Button (Squishy 3D Purple Clay)
<Button variant="clayPurple" size="lg">
  অতিরিক্ত রাউন্ড কিনুন · ৬০ XP
</Button>

// Prestige Gold Clay Button
<Button variant="clayGold" size="sm">
  স্ট্রিক রিস্টোর করুন
</Button>
```

### Clay Badge
```jsx
import { Badge } from "@/components/ui/badge";

<Badge variant="clayGold">১০০ XP</Badge>
<Badge variant="clayEmerald">টুর্নামেন্ট সক্রিয়</Badge>
<Badge variant="clayRose">মিসড দিন</Badge>
```

### Sunken Inset Slot
```jsx
<div className="clay-inset-dark px-3 py-2 flex items-center gap-2 rounded-2xl">
  <span>আজকের বাড়তি রাউন্ড: ১টি বাকি</span>
</div>
```

---

## 6. Verification Standard
Every component change must build cleanly with:
```bash
npm run build
```
Must produce **0 errors**, **0 warnings**, and maintain all route classifications.
