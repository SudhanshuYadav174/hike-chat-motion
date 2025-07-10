
import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

export const useFriendRequests = (currentUserId: string) => {
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);

  const fetchPendingRequests = async () => {
    try {
      const { data, error } = await supabase
        .from('friend_requests')
        .select('id')
        .eq('requested_id', currentUserId)
        .eq('status', 'pending');

      if (error) {
        console.error('Pending requests fetch error:', error);
        setPendingRequestsCount(0);
        return;
      }
      
      setPendingRequestsCount(data?.length || 0);
    } catch (error: any) {
      console.error('Failed to fetch pending requests:', error);
      setPendingRequestsCount(0);
    }
  };

  useEffect(() => {
    fetchPendingRequests();

    // Set up real-time listener for friend requests
    const friendRequestsChannel = supabase
      .channel('friend-requests-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'friend_requests',
          filter: `requested_id=eq.${currentUserId}`,
        },
        () => {
          fetchPendingRequests();
        }
      )
      .subscribe();

    return () => {
      friendRequestsChannel.unsubscribe();
    };
  }, [currentUserId]);

  return { pendingRequestsCount };
};
