// Browser-only stand-in for react-native-svg in the component library: the package's own entry points
// at native TurboModules, which Vite's dependency optimiser can't bundle. Orbit only draws plain paths.
import React from 'react';
export default function Svg(props: React.SVGProps<SVGSVGElement>) { return <svg {...props} />; }
export function Path(props: React.SVGProps<SVGPathElement>) { return <path {...props} />; }
