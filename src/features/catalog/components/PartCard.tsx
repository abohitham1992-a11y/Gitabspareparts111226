import { ArrowUpRight, MapPin } from 'lucide-react';
import type { Part } from '@/features/catalog/types';
import { ProductArtwork } from './ProductArtwork';

type PartCardProps = {
  part: Part;
};

export function PartCard({ part }: PartCardProps) {
  const isLowStock = part.stock_quantity < 10;

  return (
    <article className="part-card">
      <div className="part-card-art"><ProductArtwork type={part.visual_type} /><button className="quick-view" aria-label={`View ${part.name}`}><ArrowUpRight size={17} /></button></div>
      <div className="part-card-body">
        <div className="part-card-heading"><div><p className="eyebrow">{part.category}</p><h3>{part.name}</h3></div><span className={isLowStock ? 'stock-badge low' : 'stock-badge'}>{isLowStock ? 'Low stock' : 'In stock'}</span></div>
        <p className="fitment">{part.make} {part.model} · {part.year}</p>
        <div className="part-card-meta"><span>P/N: {part.part_number}</span><span className="price">${part.price.toFixed(2)}</span></div>
        <div className="location-row"><MapPin size={14} /> {part.location} <span className="quantity">{part.stock_quantity} available</span></div>
      </div>
    </article>
  );
}
