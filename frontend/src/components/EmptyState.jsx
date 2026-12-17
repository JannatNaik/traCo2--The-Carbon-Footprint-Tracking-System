import { Leaf } from 'lucide-react';

export default function EmptyState({ icon: Icon = Leaf, title, description, action }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-10 text-center space-y-2">
      <Icon className="mx-auto text-primary-400" size={36} aria-hidden="true" />
      <h3 className="text-base font-semibold text-gray-800">{title}</h3>
      {description && <p className="text-sm text-gray-500 max-w-md mx-auto">{description}</p>}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
