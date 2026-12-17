export default function LoadingSpinner({ size = 'md', fullScreen = false }) {
  const sizes = { sm: 'h-4 w-4', md: 'h-8 w-8', lg: 'h-12 w-12' };
  const wrapper = fullScreen
    ? 'flex items-center justify-center h-screen w-screen bg-gray-50'
    : 'flex items-center justify-center p-8';
  return (
    <div className={wrapper}>
      <div className={`animate-spin rounded-full border-4 border-gray-200 border-t-primary-600 ${sizes[size]}`} />
    </div>
  );
}
