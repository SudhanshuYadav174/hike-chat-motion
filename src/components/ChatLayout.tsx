
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { UserList } from './UserList';
import { ChatWindow } from './ChatWindow';
import { AuthModal } from './AuthModal';
import { ThemeToggle } from './ThemeToggle';
import { ProfileModal } from './ProfileModal';
import { Menu, MessageSquare, Users, LogOut, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import type { User as SupabaseUser, Session } from '@supabase/supabase-js';

export const ChatLayout = () => {
  const [selectedChat, setSelectedChat] = useState<string | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<any>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  const fetchUserProfile = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (error && error.code !== 'PGRST116') {
        console.error('Profile fetch error:', error);
        return;
      }

      setUserProfile(data);
    } catch (error) {
      console.error('Failed to fetch profile:', error);
    }
  };

  useEffect(() => {
    // Set up auth state listener
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setSession(session);
        setUser(session?.user ?? null);
        setLoading(false);
        
        if (session?.user) {
          setShowAuthModal(false);
          fetchUserProfile(session.user.id);
        } else {
          setShowAuthModal(true);
          setUserProfile(null);
        }
      }
    );

    // Check for existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
      
      if (session?.user) {
        fetchUserProfile(session.user.id);
      } else {
        setShowAuthModal(true);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const handleAuth = () => {
    setShowAuthModal(false);
  };

  const handleSignOut = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      
      toast({
        title: "Signed out successfully",
        description: "You have been logged out of HikeChat.",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Sign out error",
        description: error.message,
      });
    }
  };

  const handleProfileUpdate = () => {
    if (user) {
      fetchUserProfile(user.id);
    }
  };

  if (loading) {
    return (
      <div className="h-screen bg-gradient-hike flex items-center justify-center">
        <motion.div
          className="w-16 h-16 rounded-full bg-gradient-to-r from-hike-purple-500 to-hike-pink-500 flex items-center justify-center"
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
        >
          <MessageSquare size={28} className="text-white" />
        </motion.div>
      </div>
    );
  }

  if (!user) {
    return <AuthModal isOpen={showAuthModal} onAuth={handleAuth} />;
  }

  return (
    <div className="h-screen bg-gradient-hike flex relative">
      {/* Fixed Header with Controls */}
      <div className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between p-4 bg-black/20 backdrop-blur-sm border-b border-white/10">
        {/* Mobile Menu Button - Always visible */}
        <Button
          variant="ghost"
          size="icon"
          className="glass text-white hover:bg-white/20 md:hidden"
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        >
          <Menu size={20} />
        </Button>
        
        {/* Desktop menu button - hidden on mobile */}
        <Button
          variant="ghost"
          size="icon"
          className="glass text-white hover:bg-white/20 hidden md:block"
          onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        >
          <Menu size={20} />
        </Button>

        <div className="flex items-center gap-2">
          {/* Profile Button */}
          <Button
            variant="ghost"
            size="icon"
            className="glass text-white hover:bg-white/20"
            onClick={() => setShowProfileModal(true)}
            title="Profile Settings"
          >
            <User size={20} />
          </Button>

          {/* Sign Out Button */}
          <Button
            variant="ghost"
            size="icon"
            className="glass text-white hover:bg-white/20"
            onClick={handleSignOut}
            title="Sign Out"
          >
            <LogOut size={20} />
          </Button>

          {/* Theme Toggle */}
          <ThemeToggle />
        </div>
      </div>

      {/* Mobile Overlay */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 z-40"
            onClick={() => setIsMobileMenuOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <motion.div
        initial={false}
        animate={{ 
          x: isMobileMenuOpen ? 0 : -320
        }}
        className="fixed left-0 top-0 h-full w-80 z-50 md:relative md:translate-x-0 md:w-80 glass border-r border-white/10"
        style={{ paddingTop: '80px' }} // Account for fixed header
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
            {userProfile && (
              <p className="text-white/70 text-sm mt-2">
                Welcome, {userProfile.username || user.email}!
              </p>
            )}
          </div>

          {/* User List */}
          <div className="flex-1 overflow-hidden">
            <UserList 
              selectedChat={selectedChat}
              onSelectChat={(chatId) => {
                setSelectedChat(chatId);
                setIsMobileMenuOpen(false);
              }}
              currentUserId={user.id}
            />
          </div>
        </div>
      </motion.div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col relative" style={{ paddingTop: '80px' }}>
        {selectedChat ? (
          <ChatWindow chatId={selectedChat} currentUserId={user.id} />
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
                Add friends and start chatting! Click the menu button to open your friend list and add new friends.
              </p>
              <Button
                onClick={() => setIsMobileMenuOpen(true)}
                className="bg-hike-purple-500 hover:bg-hike-purple-600 text-white"
              >
                <Menu className="mr-2" size={16} />
                Open Friend List
              </Button>
            </div>
          </motion.div>
        )}
      </div>

      {/* Profile Modal */}
      <ProfileModal
        isOpen={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        currentUserId={user.id}
        currentUserProfile={userProfile}
        onProfileUpdate={handleProfileUpdate}
      />
    </div>
  );
};
