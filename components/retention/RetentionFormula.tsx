import { InfoOutlined } from '@mui/icons-material';
import { IconButton, Tooltip } from '@mui/material';

export function RetentionFormula({ label, formula }: { label: string; formula: string }) {
  return (
    <Tooltip title={formula} describeChild enterTouchDelay={0}>
      <IconButton size="small" aria-label={`Formula for ${label}`}>
        <InfoOutlined fontSize="inherit" />
      </IconButton>
    </Tooltip>
  );
}
