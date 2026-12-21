
import React, { useState, useEffect } from 'react';
import { Card } from '@/components/ui/card';
import { Template } from '@/types/template';
import DocumentPreviewModal from './DocumentPreviewModal';
import { userDocumentService } from '@/services/userDocumentService';
import { useAuth } from '@/hooks/useAuth';
import { toast } from '@/components/ui/use-toast';
import TemplateCardBadges from './template-card/TemplateCardBadges';
import TemplateCardHeader from './template-card/TemplateCardHeader';
import TemplateCardContent from './template-card/TemplateCardContent';
import TemplateCardActions from './template-card/TemplateCardActions';

interface TemplateCardProps {
  template: Template;
  searchQuery?: string;
  onPreview?: (template: Template) => void;
  onDownload?: (template: Template) => void;
}

const TemplateCard = ({ template, searchQuery = '', onPreview, onDownload }: TemplateCardProps) => {
  const { user } = useAuth();
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);

  useEffect(() => {
    if (user) {
      checkFavoriteStatus();
    }
  }, [user, template.id]);

  const checkFavoriteStatus = async () => {
    try {
      const favoriteStatus = await userDocumentService.checkIfFavorite(template.id);
      setIsFavorite(favoriteStatus);
    } catch (error) {
      console.error('Error checking favorite status:', error);
    }
  };

  // docs/cleanup-1: templates are no longer sold, so every template downloads straight away.
  const handleDownload = () => {
    onDownload?.(template);
  };

  const handlePreview = () => {
    setIsPreviewOpen(true);
    onPreview?.(template);
  };

  const handleToggleFavorite = async () => {
    if (!user) {
      toast({
        title: "Sign In Required",
        description: "Please sign in to add favorites.",
        variant: "destructive"
      });
      return;
    }

    try {
      if (isFavorite) {
        await userDocumentService.removeFromFavorites(template.id);
        setIsFavorite(false);
        toast({
          title: "Removed from Favorites",
          description: "Template removed from your favorites."
        });
      } else {
        await userDocumentService.addToFavorites(template.id);
        setIsFavorite(true);
        toast({
          title: "Added to Favorites",
          description: "Template added to your favorites."
        });
      }
    } catch (error) {
      console.error('Error toggling favorite:', error);
      toast({
        title: "Error",
        description: "Failed to update favorites.",
        variant: "destructive"
      });
    }
  };

  return (
    <>
      <Card className="hover:shadow-lg transition-shadow relative group">
        <TemplateCardBadges
          featured={template.featured}
          trending={template.trending}
          isNew={template.isNew}
        />

        <TemplateCardHeader
          title={template.title}
          description={template.description}
          categoryName={template.category.name}
          subcategory={template.subcategory}
          searchQuery={searchQuery}
          isFavorite={isFavorite}
          onToggleFavorite={handleToggleFavorite}
        />
        
        <TemplateCardContent
          fileType={template.fileType}
          fileSize={template.fileSize}
          version={template.version}
          licenseType={template.license.type}
          isRoyaltyFree={template.isRoyaltyFree}
          canResell={template.canResell}
          tags={template.tags}
          rating={template.rating}
          reviewCount={template.reviewCount}
          downloads={template.downloads}
          difficulty={template.difficulty}
          searchQuery={searchQuery}
        />

        <TemplateCardActions
          onPreview={handlePreview}
          onDownload={handleDownload}
        />
      </Card>

      <DocumentPreviewModal
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        template={template}
        onDownload={handleDownload}
        onToggleFavorite={handleToggleFavorite}
        isFavorite={isFavorite}
      />
    </>
  );
};

export default TemplateCard;
