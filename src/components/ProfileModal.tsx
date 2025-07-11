
import { useState, useRef } from 'react';
import { motion } from 'framer-motion';
import { X, Camera, Save, User, Phone, MessageSquare, Ban, UserMinus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserId: string;
  currentUserProfile: any;
  onProfileUpdate?: () => void;
}

export const ProfileModal = ({ isOpen, onClose, currentUserId, currentUserProfile, onProfileUpdate }: ProfileModalProps) => {
  const [profile, setProfile] = useState(currentUserProfile || {});
  const [loading, setLoading] = useState(false);
  const [blockedUsers, setBlockedUsers] = useState<any[]>([]);
  const [blockedUsersLoading, setBlockedUsersLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const handleImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      setLoading(true);
      
      const fileExt = file.name.split('.').pop();
      const fileName = `${currentUserId}/avatar.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from('profiles')
        .upload(fileName, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('profiles')
        .getPublicUrl(fileName);

      setProfile(prev => ({ ...prev, avatar_url: publicUrl }));
      
      toast({
        title: "Profile photo updated",
        description: "Your profile photo has been uploaded successfully.",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Upload failed",
        description: error.message,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveProfile = async () => {
    try {
      setLoading(true);
      
      const { error } = await supabase
        .from('profiles')
        .update({
          username: profile.username,
          bio: profile.bio,
          phone: profile.phone,
          avatar_url: profile.avatar_url,
          status: profile.status || 'online'
        })
        .eq('id', currentUserId);

      if (error) throw error;

      toast({
        title: "Profile updated",
        description: "Your profile has been saved successfully.",
      });

      onProfileUpdate?.();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Update failed",
        description: error.message,
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchBlockedUsers = async () => {
    try {
      setBlockedUsersLoading(true);
      const { data, error } = await supabase
        .from('blocked_users')
        .select(`
          *,
          blocked_profile:profiles!blocked_users_blocked_id_fkey(id, username, avatar_url)
        `)
        .eq('blocker_id', currentUserId);

      if (error) throw error;
      setBlockedUsers(data || []);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Failed to load blocked users",
        description: error.message,
      });
    } finally {
      setBlockedUsersLoading(false);
    }
  };

  const handleUnblockUser = async (blockedUserId: string) => {
    try {
      const { error } = await supabase
        .from('blocked_users')
        .delete()
        .eq('blocker_id', currentUserId)
        .eq('blocked_id', blockedUserId);

      if (error) throw error;

      setBlockedUsers(prev => prev.filter(user => user.blocked_id !== blockedUserId));
      
      toast({
        title: "User unblocked",
        description: "The user has been unblocked successfully.",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Unblock failed",
        description: error.message,
      });
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md glass text-white border-white/20">
        <DialogHeader>
          <DialogTitle className="gradient-text">Profile Settings</DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="profile" className="w-full">
          <TabsList className="grid w-full grid-cols-2 glass">
            <TabsTrigger value="profile" className="text-white">Profile</TabsTrigger>
            <TabsTrigger value="blocked" className="text-white" onClick={fetchBlockedUsers}>Blocked Users</TabsTrigger>
          </TabsList>

          <TabsContent value="profile" className="space-y-4 mt-4">
            <div className="flex flex-col items-center space-y-4">
              <div className="relative">
                <Avatar className="w-24 h-24">
                  <AvatarImage src={profile.avatar_url} alt="Profile" />
                  <AvatarFallback className="bg-gradient-to-r from-hike-purple-400 to-hike-pink-400 text-white text-xl">
                    {profile.username?.charAt(0) || 'U'}
                  </AvatarFallback>
                </Avatar>
                <Button
                  size="icon"
                  variant="outline"
                  className="absolute -bottom-2 -right-2 w-8 h-8 rounded-full glass border-white/20"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={loading}
                >
                  <Camera size={14} />
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </div>

              <div className="w-full space-y-3">
                <div>
                  <label className="text-sm text-white/70 mb-1 block">Username</label>
                  <Input
                    value={profile.username || ''}
                    onChange={(e) => setProfile(prev => ({ ...prev, username: e.target.value }))}
                    className="glass border-white/20 text-white"
                    placeholder="Enter your username"
                  />
                </div>

                <div>
                  <label className="text-sm text-white/70 mb-1 block">Bio</label>
                  <Textarea
                    value={profile.bio || ''}
                    onChange={(e) => setProfile(prev => ({ ...prev, bio: e.target.value }))}
                    className="glass border-white/20 text-white resize-none"
                    placeholder="Tell us about yourself..."
                    rows={3}
                  />
                </div>

                <div>
                  <label className="text-sm text-white/70 mb-1 block">Phone</label>
                  <Input
                    value={profile.phone || ''}
                    onChange={(e) => setProfile(prev => ({ ...prev, phone: e.target.value }))}
                    className="glass border-white/20 text-white"
                    placeholder="Enter your phone number"
                  />
                </div>
              </div>

              <Button
                onClick={handleSaveProfile}
                disabled={loading}
                className="w-full bg-gradient-to-r from-hike-purple-500 to-hike-pink-500 hover:from-hike-purple-600 hover:to-hike-pink-600"
              >
                <Save size={16} className="mr-2" />
                {loading ? 'Saving...' : 'Save Profile'}
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="blocked" className="space-y-4 mt-4">
            <div className="space-y-3 max-h-60 overflow-y-auto">
              {blockedUsersLoading ? (
                <div className="text-center text-white/70">Loading...</div>
              ) : blockedUsers.length === 0 ? (
                <div className="text-center text-white/70 py-8">
                  <Ban className="mx-auto mb-2" size={32} />
                  <p>No blocked users</p>
                </div>
              ) : (
                blockedUsers.map((user) => (
                  <div key={user.id} className="flex items-center justify-between p-3 glass rounded-lg border border-white/10">
                    <div className="flex items-center space-x-3">
                      <Avatar className="w-10 h-10">
                        <AvatarImage src={user.blocked_profile?.avatar_url} alt="User" />
                        <AvatarFallback className="bg-gradient-to-r from-hike-purple-400 to-hike-pink-400 text-white">
                          {user.blocked_profile?.username?.charAt(0) || 'U'}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="text-white font-medium">{user.blocked_profile?.username || 'Unknown User'}</p>
                        <p className="text-white/50 text-xs">Blocked on {new Date(user.created_at).toLocaleDateString()}</p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleUnblockUser(user.blocked_id)}
                      className="border-red-400/50 text-red-400 hover:bg-red-400/10"
                    >
                      Unblock
                    </Button>
                  </div>
                ))
              )}
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
};
