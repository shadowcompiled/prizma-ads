// remotion.config.ts
// Remotion CLI configuration — used for local preview + development.
// Server-side rendering uses @remotion/renderer directly (not this file).

import { Config } from "@remotion/cli/config";

Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);

// Portrait Instagram format
Config.overrideWebpackConfig((config) => config);
