Shrub — Single-Page Landing Site

Zero-dependency static site built for quick scanning by 9Zero reviewers and technical judges. Ready to deploy free in under a minute with no build step.

Files
index.html — Above-the-fold hero, 3 quick proof blocks, interactive R744 model inspector, system boundaries, and footer/contact.
styles.css — High-contrast dark climate-tech design system (responsive desktop, tablet, mobile).
app.js — Interactive P–h cycle preview, controls, copy/download handlers, and optional external repo URL config.
shrub_r744_model.py — Standalone Python + CoolProp thermodynamic script (matches the embedded code viewer).
Quick Free Hosting (Netlify Drop)
Go to https://app.netlify.com/drop
Drag and drop this entire shrub-landing folder onto the upload box.
Netlify publishes a live HTTPS link immediately (you can rename the subdomain to something like shrub-cooling.netlify.app under Site settings).
Link Your External CoolProp / GitHub Repo (Optional)

Open app.js and paste your live GitHub or Google Colab URL into:

js
const CONFIG = {
  EXTERNAL_MODEL_URL: "https://github.com/your-username/shrub-r744-model",
  ...
};

When set, an Open CoolProp Repo ↗ button automatically appears at the top of the Thermodynamic Model section.

Local Preview

Open index.html directly in any browser, or run a local static server if preferred.
