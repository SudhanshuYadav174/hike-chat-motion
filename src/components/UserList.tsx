
import { useState } from 'react';
import { motion } from 'framer-motion';
import { Search, User, Users } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

interface UserListProps {
  selectedChat: string | null;
  onSelectChat: (chatId: string) => void;
}

// Mock data - replace with real data from Supabase
const mockUsers = [
  { id: '1', name: 'Alice Johnson', avatar: 'https://images.unsplash.com/photo-1494790108755-2616c24ba21b?w=50&h=50&fit=crop&crop=face', online: true, lastMessage: 'Hey! How are you doing?', timestamp: '2 min ago' },
  { id: '2', name: 'Bob Smith', avatar: 'https://images.unsplash.com/photo-1599566150163-29194dcaad36?w=50&h=50&fit=crop&crop=face', online: false, lastMessage: 'See you tomorrow!', timestamp: '1 hour ago' },
  { id: '3', name: 'Carol Davis', avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=50&h=50&fit=crop&crop=face', online: true, lastMessage: 'That sounds great!', timestamp: '3 hours ago' },
  { id: '4', name: 'David Wilson', avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=50&h=50&fit=crop&crop=face', online: true, lastMessage: 'Can we reschedule?', timestamp: '1 day ago' },
];

const mockGroups = [
  { id: 'group1', name: 'Design Team', avatar: '', members: 5, lastMessage: 'New designs uploaded', timestamp: '30 min ago' },
  { id: 'group2', name: 'Project Alpha', avatar: '', members: 8, lastMessage: 'Meeting at 3 PM', timestamp: '2 hours ago' },
];

export const UserList = ({ selectedChat, onSelectChat }: UserListProps) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'users' | 'groups'>('users');

  const filteredUsers = mockUsers.filter(user =>
    user.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredGroups = mockGroups.filter(group =>
    group.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="h-full flex flex-col">
      {/* Search */}
      <div className="p-4 border-b border-white/10">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-white/50" size={16} />
          <Input
            placeholder="Search conversations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10 glass border-white/20 text-white placeholder:text-white/50 focus:border-hike-purple-400"
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-white/10">
        <Button
          variant={activeTab === 'users' ? 'default' : 'ghost'}
          className={`flex-1 rounded-none ${activeTab === 'users' ? 'bg-hike-purple-500 text-white' : 'text-white/70 hover:text-white hover:bg-white/10'}`}
          onClick={() => setActiveTab('users')}
        >
          <User size={16} className="mr-2" />
          Users
        </Button>
        <Button
          variant={activeTab === 'groups' ? 'default' : 'ghost'}
          className={`flex-1 rounded-none ${activeTab === 'groups' ? 'bg-hike-purple-500 text-white' : 'text-white/70 hover:text-white hover:bg-white/10'}`}
          onClick={() => setActiveTab('groups')}
        >
          <Users size={16} className="mr-2" />
          Groups
        </Button>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === 'users' ? (
          <div className="space-y-1 p-2">
            {filteredUsers.map((user, index) => (
              <motion.div
                key={user.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3, delay: index * 0.1 }}
                className={`p-3 rounded-xl cursor-pointer transition-all duration-200 hover:bg-white/10 ${
                  selectedChat === user.id ? 'bg-hike-purple-500/30 border border-hike-purple-400/50' : ''
                }`}
                onClick={() => onSelectChat(user.id)}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                <div className="flex items-center space-x-3">
                  <div className="relative">
                    <Avatar className="w-12 h-12">
                      <AvatarImage src={user.avatar} alt={user.name} />
                      <AvatarFallback className="bg-gradient-to-r from-hike-purple-400 to-hike-pink-400 text-white">
                        {user.name.charAt(0)}
                      </AvatarFallback>
                    </Avatar>
                    <div className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-background ${
                      user.online ? 'bg-green-400' : 'bg-gray-400'
                    }`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-white truncate">{user.name}</h3>
                      <span className="text-xs text-white/50">{user.timestamp}</span>
                    </div>
                    <p className="text-sm text-white/70 truncate">{user.lastMessage}</p>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        ) : (
          <div className="space-y-1 p-2">
            {filteredGroups.map((group, index) => (
              <motion.div
                key={group.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3, delay: index * 0.1 }}
                className={`p-3 rounded-xl cursor-pointer transition-all duration-200 hover:bg-white/10 ${
                  selectedChat === group.id ? 'bg-hike-purple-500/30 border border-hike-purple-400/50' : ''
                }`}
                onClick={() => onSelectChat(group.id)}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                <div className="flex items-center space-x-3">
                  <div className="w-12 h-12 rounded-full bg-gradient-to-r from-hike-orange-400 to-hike-pink-400 flex items-center justify-center">
                    <Users size={20} className="text-white" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-white truncate">{group.name}</h3>
                      <span className="text-xs text-white/50">{group.timestamp}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <p className="text-sm text-white/70 truncate">{group.lastMessage}</p>
                      <span className="text-xs text-white/50">{group.members} members</span>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
