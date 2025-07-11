
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MoreVertical, Reply, Trash2, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface MessageActionsProps {
  messageId: string;
  isOwnMessage: boolean;
  onReply: (messageId: string) => void;
  onDelete: (messageId: string) => void;
  messageText: string;
}

export const MessageActions = ({ messageId, isOwnMessage, onReply, onDelete, messageText }: MessageActionsProps) => {
  const [isOpen, setIsOpen] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(messageText);
    setIsOpen(false);
  };

  const handleReply = () => {
    onReply(messageId);
    setIsOpen(false);
  };

  const handleDelete = () => {
    onDelete(messageId);
    setIsOpen(false);
  };

  return (
    <div className="relative">
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setIsOpen(!isOpen)}
        className="w-6 h-6 text-white/50 hover:text-white hover:bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity"
      >
        <MoreVertical size={14} />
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
              className="absolute top-0 right-full mr-2 z-50 glass border border-white/20 rounded-lg py-1 min-w-32"
            >
              <Button
                variant="ghost"
                size="sm"
                onClick={handleReply}
                className="w-full justify-start text-white/70 hover:text-white hover:bg-white/10 px-3 py-1"
              >
                <Reply size={14} className="mr-2" />
                Reply
              </Button>
              
              <Button
                variant="ghost"
                size="sm"
                onClick={handleCopy}
                className="w-full justify-start text-white/70 hover:text-white hover:bg-white/10 px-3 py-1"
              >
                <Copy size={14} className="mr-2" />
                Copy
              </Button>

              {isOwnMessage && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleDelete}
                  className="w-full justify-start text-red-400 hover:text-red-300 hover:bg-red-400/10 px-3 py-1"
                >
                  <Trash2 size={14} className="mr-2" />
                  Delete
                </Button>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
};
