
import React from 'react';
import { Download, Eye } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface TemplateCardActionsProps {
  onPreview: () => void;
  onDownload: () => void;
}

const TemplateCardActions = ({ onPreview, onDownload }: TemplateCardActionsProps) => {
  return (
    <div className="flex gap-2 px-6 pb-6">
      <Button 
        size="sm" 
        variant="outline" 
        className="flex-1"
        onClick={onPreview}
      >
        <Eye className="h-4 w-4 mr-1" />
        Preview
      </Button>
      <Button 
        size="sm" 
        className="flex-1"
        onClick={onDownload}
      >
        <Download className="h-4 w-4 mr-1" />
        Download free
      </Button>
    </div>
  );
};

export default TemplateCardActions;
