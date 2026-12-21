
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';

type UserDocumentInsert = Database['public']['Tables']['user_documents']['Insert'];
type UserDocumentRow = Database['public']['Tables']['user_documents']['Row'];
type UserFavoriteInsert = Database['public']['Tables']['user_favorites']['Insert'];
type UserFavoriteRow = Database['public']['Tables']['user_favorites']['Row'];

export const userDocumentService = {
  // docs/security-1: there is no addPurchase or updateDownloadCount. A purchase is recorded only by the server
  // (stripe-webhook, after Stripe says it is paid); the browser never writes to user_documents.

  async getUserPurchases() {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      throw new Error('User not authenticated');
    }

    const { data, error } = await supabase
      .from('user_documents')
      .select(`
        *,
        documents:document_id (
          id,
          title,
          description,
          category,
          subcategory,
          file_name,
          price,
          thumbnail_url
        )
      `)
      .eq('user_id', user.id)
      .order('purchased_at', { ascending: false });

    if (error) {
      throw error;
    }

    return data;
  },

  async addToFavorites(documentId: string) {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      throw new Error('User not authenticated');
    }

    const { data, error } = await supabase
      .from('user_favorites')
      .insert({
        user_id: user.id,
        document_id: documentId
      })
      .select()
      .single();

    if (error) {
      throw error;
    }

    return data;
  },

  async removeFromFavorites(documentId: string) {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      throw new Error('User not authenticated');
    }

    const { error } = await supabase
      .from('user_favorites')
      .delete()
      .eq('user_id', user.id)
      .eq('document_id', documentId);

    if (error) {
      throw error;
    }
  },

  async getUserFavorites() {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      throw new Error('User not authenticated');
    }

    const { data, error } = await supabase
      .from('user_favorites')
      .select(`
        *,
        documents:document_id (
          id,
          title,
          description,
          category,
          subcategory,
          file_name,
          price,
          thumbnail_url
        )
      `)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      throw error;
    }

    return data;
  },

  async checkIfFavorite(documentId: string) {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      return false;
    }

    // Validate that documentId is a valid UUID before querying
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(documentId)) {
      // If documentId is not a UUID (e.g., template numeric ID), return false
      return false;
    }

    const { data, error } = await supabase
      .from('user_favorites')
      .select('id')
      .eq('user_id', user.id)
      .eq('document_id', documentId)
      .maybeSingle();

    if (error) {
      console.error('Error checking favorite status:', error);
      return false;
    }

    return !!data;
  }
};
