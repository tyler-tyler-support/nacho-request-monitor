// Forge component registration (side-effect imports). Only components in use are imported
// to keep the popup bundle small. Imported once from index.tsx; never loaded under Jest.
import '@tylertech/forge/button';
import '@tylertech/forge/badge';
import '@tylertech/forge/inline-message';
import '@tylertech/forge/icon';
import '@tylertech/forge/icon-button';
import '@tylertech/forge/text-field';
import '@tylertech/forge/field';
import '@tylertech/forge/switch';
import '@tylertech/forge/card';
import '@tylertech/forge/dialog';
import '@tylertech/forge/tabs';
import '@tylertech/forge/divider';
import '@tylertech/forge/list';
import '@tylertech/forge/tooltip';
import '@tylertech/forge/expansion-panel';
import '@tylertech/forge/open-icon';
