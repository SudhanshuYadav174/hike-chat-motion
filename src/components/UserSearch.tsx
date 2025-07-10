
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';

interface UserSearchProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
}

export const UserSearch = ({ searchQuery, onSearchChange }: UserSearchProps) => {
  return (
    <div className="p-4 border-b border-white/10">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-white/50" size={16} />
        <Input
          placeholder="Search friends..."
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          className="pl-10 glass border-white/20 text-white placeholder:text-white/50 focus:border-hike-purple-400"
        />
      </div>
    </div>
  );
};
