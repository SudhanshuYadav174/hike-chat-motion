
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { UserList } from './UserList';
import { ChatWindow } from './ChatWindow';
import { AuthModal } from './AuthModal';
import { ThemeToggle } from './ThemeToggle';
import { Menu, MessageSquare, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';

export const ChatLayout = () => {
  const [selectedChat, setSelectedChat] = useState<string | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const handleAuth = () => {
    setIsAuthenticated(true);
    setShowAuthModal(false);
  };

  if (!isAuthenticated) {
    return <AuthModal isOpen={showAuthModal} onAuth={handleAuth} />;
  }

  return (
    <div className="h-screen bg-gradient-hike flex">
      {/* Mobile Menu Button */}
      <Button
        variant="ghost"
        size="icon"
        className="fixed top-4 left-4 z-50 md:hidden glass text-white hover:bg-white/20"
        onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
      >
        <Menu size={20} />
      </Button>

      {/* Theme Toggle */}
      <div className="fixed top-4 right-4 z-50">
        <ThemeToggle />
      </div>

      {/* Mobile Overlay */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 z-40 md:hidden"
            onClick={() => setIsMobileMenuOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <motion.div
        initial={false}
        animate={{ 
          x: isMobileMenuOpen ? 0 : -320,
          opacity: isMobileMenuOpen ? 1 : 0
        }}
        className="fixed left-0 top-0 h-full w-80 z-50 md:relative md:translate-x-0 md:opacity-100 md:w-80 glass border-r border-white/10"
      >
        <div className="h-full flex flex-col">
          {/* Header */}
          <div className="p-6 border-b border-white/10">
            <motion.h1 
              className="text-2xl font-bold gradient-text flex items-center gap-2"
              initial={{ scale: 0.9 }}
              animate={{ scale: 1 }}
              transition={{ duration: 0.5 }}
            >
              <MessageSquare className="text-hike-purple-400" size={28} />
              HikeChat
            </motion.h1>
          </div>

          {/* User List */}
          <div className="flex-1 overflow-hidden">
            <UserList 
              selectedChat={selectedChat}
              onSelectChat={(chatId) => {
                setSelectedChat(chatId);
                setIsMobileMenuOpen(false);
              }}
            />
          </div>
        </div>
      </motion.div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col relative">
        {selectedChat ? (
          <ChatWindow chatId={selectedChat} />
        ) : (
          <motion.div 
            className="flex-1 flex items-center justify-center p-8"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="text-center max-w-md">
              <motion.div
                className="w-24 h-24 mx-auto mb-6 rounded-full bg-gradient-to-r from-hike-purple-500 to-hike-pink-500 flex items-center justify-center"
                animate={{ y: [0, -10, 0] }}
                transition={{ duration: 3, repeat: Infinity, repeatType: "reverse" }}
              >
                <Users size={40} className="text-white" />
              </motion.div>
              <h2 className="text-3xl font-bold mb-4 gradient-text">
                Welcome to HikeChat
              </h2>
              <p className="text-white/70 text-lg leading-relaxed mb-6">
                Click the menu button in the top-left corner to open the sidebar and select a conversation to start chatting.
              </p>
              <Button
                onClick={() => setIsMobileMenuOpen(true)}
                className="md:hidden bg-hike-purple-500 hover:bg-hike-purple-600 text-white"
              >
                <Menu className="mr-2" size={16} />
                Open Conversations
              </Button>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
};
