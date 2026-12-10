import { Battery, CircleDot, Cog, Droplets, Gauge, GitBranch, Sparkles, Wind } from 'lucide-react';

type ProductArtworkProps = {
  type: string;
};

export function ProductArtwork({ type }: ProductArtworkProps) {
  if (type === 'brake-disc') {
    return <div className="artwork artwork-disc"><CircleDot size={108} strokeWidth={1.2} /><div className="artwork-hole" /></div>;
  }
  if (type === 'spark-plug') {
    return <div className="artwork artwork-spark"><Sparkles size={34} /><div className="spark-core" /><div className="spark-tip" /></div>;
  }
  if (type === 'alternator') {
    return <div className="artwork artwork-alternator"><Gauge size={74} strokeWidth={1.2} /><div className="alternator-ring" /><Cog className="alternator-cog" size={30} /></div>;
  }
  if (type === 'oil-filter' || type === 'cabin-filter') {
    return <div className="artwork artwork-filter"><Droplets size={38} /><span>{type === 'oil-filter' ? 'OIL' : 'AIR'}</span></div>;
  }
  if (type === 'battery') return <div className="artwork artwork-battery"><Battery size={92} strokeWidth={1.1} /><span>12V</span></div>;
  if (type === 'wiper') return <div className="artwork artwork-wiper"><Wind size={92} strokeWidth={1.1} /></div>;
  return <div className="artwork artwork-strut"><GitBranch size={96} strokeWidth={1.1} /></div>;
}
