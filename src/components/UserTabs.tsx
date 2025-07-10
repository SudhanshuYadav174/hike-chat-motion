
import { User, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface UserTabsProps {
  activeTab: 'friends' | 'groups';
  onTabChange: (tab: 'friends' | 'groups') => void;
}

export const UserTabs = ({ activeTab, onTabChange }: UserTabsProps) => {
  return (
    <div className="flex border-b border-white/10">
      <Button
        variant={activeTab === 'friends' ? 'default' : 'ghost'}
        className={`flex-1 rounded-none ${activeTab === 'friends' ? 'bg-hike-purple-500 text-white' : 'text-white/70 hover:text-white hover:bg-white/10'}`}
        onClick={() => onTabChange('friends')}
      >
        <User size={16} className="mr-2" />
        Friends
      </Button>
      <Button
        variant={activeTab === 'groups' ? 'default' : 'ghost'}
        className={`flex-1 rounded-none ${activeTab === 'groups' ? 'bg-hike-purple-500 text-white' : 'text-white/70 hover:text-white hover:bg-white/10'}`}
        onClick={() => onTabChange('groups')}
      >
        <Users size={16} className="mr-2" />
        Groups
      </Button>
    </div>
  );
};
