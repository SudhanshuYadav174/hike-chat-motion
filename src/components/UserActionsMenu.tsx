
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MoreVertical, UserMinus, Ban, MessageSquareX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface UserActionsMenuProps {
  friendUserId: string;
  friendUsername: string;
  currentUserId: string;
  onFriendRemoved?: () => void;
}

export const UserActionsMenu = ({ friendUserId, friendUsername, currentUserId, onFriendRemoved }: UserActionsMenuProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const { toast } = useToast();

  const handleBlockUser = async () => {
    try {
      const { error } = await supabase
        .from('blocked_users')
        .insert({
          blocker_id: currentUserId,
          blocked_id: friendUserId
        });

      if (error) throw error;

      toast({
        title: "User blocked",
        description: `${friendUsername} has been blocked successfully.`,
      });

      setIsOpen(false);
      onFriendRemoved?.();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Block failed",
        description: error.message,
      });
    }
  };

  const handleUnfriendUser = async () => {
    try {
      const { error } = await supabase
        .from('friendships')
        .delete()
        .or(`user1_id.eq.${currentUserId},user2_id.eq.${currentUserId}`)
        .or(`user1_id.eq.${friendUserId},user2_id.eq.${friendUserId}`);

      if (error) throw error;

      toast({
        title: "Friend removed",
        description: `${friendUsername} has been removed from your friends list.`,
      });

      setIsOpen(false);
      onFriendRemoved?.();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Unfriend failed",
        description: error.message,
      });
    }
  };

  return (
    <div className="relative">
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setIsOpen(!isOpen)}
        className="w-8 h-8 text-white/50 hover:text-white hover:bg-white/10"
      >
        <MoreVertical size={16} />
      </Button>

      <AnimatePresence>
        {isOpen && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setIsOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="absolute top-0 right-full mr-2 z-50 glass border border-white/20 rounded-lg py-1 min-w-36"
            >
              <Button
                variant="ghost"
                size="sm"
                onClick={handleUnfriendUser}
                className="w-full justify-start text-orange-400 hover:text-orange-300 hover:bg-orange-400/10 px-3 py-1"
              >
                <UserMinus size={14} className="mr-2" />
                Unfriend
              </Button>
              
              <Button
                variant="ghost"
                size="sm"
                onClick={handleBlockUser}
                className="w-full justify-start text-red-400 hover:text-red-300 hover:bg-red-400/10 px-3 py-1"
              >
                <Ban size={14} className="mr-2" />
                Block User
              </Button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};
