
import { UserPlus, Bell } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface UserActionsProps {
  onAddFriend: () => void;
  onShowFriendRequests: () => void;
  pendingRequestsCount: number;
}

export const UserActions = ({ onAddFriend, onShowFriendRequests, pendingRequestsCount }: UserActionsProps) => {
  return (
    <div className="p-4 border-b border-white/10 space-y-2">
      <Button
        onClick={onAddFriend}
        className="w-full bg-hike-purple-500 hover:bg-hike-purple-600 text-white"
      >
        <UserPlus size={16} className="mr-2" />
        Add Friends
      </Button>
      <Button
        onClick={onShowFriendRequests}
        variant="outline"
        className="w-full border-white/20 text-white hover:bg-white/10 relative"
      >
        <Bell size={16} className="mr-2" />
        Friend Requests
        {pendingRequestsCount > 0 && (
          <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
            {pendingRequestsCount}
          </span>
        )}
      </Button>
    </div>
  );
};
