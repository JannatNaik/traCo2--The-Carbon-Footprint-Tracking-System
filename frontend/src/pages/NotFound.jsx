import { Link } from 'react-router-dom';
import { Leaf, ArrowLeft } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 to-green-100 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-8 text-center space-y-4">
        <div className="flex items-center justify-center gap-2">
          <Leaf className="text-primary-600" size={32} />
          <span className="text-2xl font-bold text-primary-700">traCO2</span>
        </div>
        <p className="text-5xl font-extrabold text-primary-600">404</p>
        <h1 className="text-xl font-bold text-gray-900">Page Not Found</h1>
        <p className="text-sm text-gray-500">
          The page you are looking for does not exist or may have been moved.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold rounded-lg"
          >
            <ArrowLeft size={16} /> Back to Home
          </Link>
          <Link
            to="/dashboard"
            className="px-4 py-2.5 border border-gray-200 hover:bg-gray-50 text-gray-700 text-sm font-semibold rounded-lg"
          >
            Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
