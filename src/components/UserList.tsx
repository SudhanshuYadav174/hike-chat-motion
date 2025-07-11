
import { useState } from 'react';
import { Users } from 'lucide-react';
import { AddFriendModal } from './AddFriendModal';
import { FriendRequestsModal } from './FriendRequestsModal';
import { UserSearch } from './UserSearch';
import { UserActions } from './UserActions';
import { UserTabs } from './UserTabs';
import { FriendsList } from './FriendsList';
import { useFriends } from '@/hooks/useFriends';
import { useFriendRequests } from '@/hooks/useFriendRequests';

interface UserListProps {
  selectedChat: string | null;
  onSelectChat: (chatId: string) => void;
  currentUserId: string;
}

export const UserList = ({ selectedChat, onSelectChat, currentUserId }: UserListProps) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'friends' | 'groups'>('friends');
  const [showAddFriend, setShowAddFriend] = useState(false);
  const [showFriendRequests, setShowFriendRequests] = useState(false);

  const { friends, startConversation, refetchFriends } = useFriends(currentUserId);
  const { pendingRequestsCount } = useFriendRequests(currentUserId);

  const filteredFriends = friends.filter(friend =>
    friend.username.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleStartConversation = (friendUserId: string, existingConversationId?: string) => {
    startConversation(friendUserId, existingConversationId, onSelectChat);
  };

  const handleFriendRemoved = () => {
    refetchFriends();
  };

  return (
    <div className="h-full flex flex-col">
      <UserSearch searchQuery={searchQuery} onSearchChange={setSearchQuery} />
      
      <UserActions
        onAddFriend={() => setShowAddFriend(true)}
        onShowFriendRequests={() => setShowFriendRequests(true)}
        pendingRequestsCount={pendingRequestsCount}
      />

      <UserTabs activeTab={activeTab} onTabChange={setActiveTab} />

      <div className="flex-1 overflow-y-auto">
        {activeTab === 'friends' ? (
          <FriendsList
            friends={filteredFriends}
            selectedChat={selectedChat}
            onStartConversation={handleStartConversation}
            onAddFriend={() => setShowAddFriend(true)}
            onFriendRemoved={handleFriendRemoved}
            currentUserId={currentUserId}
          />
        ) : (
          <div className="text-center py-8">
            <Users className="mx-auto mb-2 text-white/50" size={32} />
            <p className="text-white/50">Groups coming soon!</p>
          </div>
        )}
      </div>

      <AddFriendModal
        isOpen={showAddFriend}
        onClose={() => setShowAddFriend(false)}
        currentUserId={currentUserId}
      />
      
      <FriendRequestsModal
        isOpen={showFriendRequests}
        onClose={() => setShowFriendRequests(false)}
        currentUserId={currentUserId}
      />
    </div>
  );
};
