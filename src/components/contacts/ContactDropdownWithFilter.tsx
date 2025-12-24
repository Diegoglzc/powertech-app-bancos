import { useState, useMemo } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { ChevronDown, ChevronUp, Plus, Check } from 'lucide-react';
import { Separator } from '@/components/ui/separator';

interface Contact {
  id: string;
  name: string;
  type: string;
  is_active: boolean;
  rfc?: string | null;
}

interface ContactDropdownWithFilterProps {
  contacts: Contact[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  onAddNew?: () => void;
  addNewLabel?: string;
  disabled?: boolean;
}

const LETTER_RANGES = [
  { label: 'A-C', letters: ['A', 'B', 'C'] },
  { label: 'D-F', letters: ['D', 'E', 'F'] },
  { label: 'G-I', letters: ['G', 'H', 'I'] },
  { label: 'J-L', letters: ['J', 'K', 'L'] },
  { label: 'M-O', letters: ['M', 'N', 'Ñ', 'O'] },
  { label: 'P-R', letters: ['P', 'Q', 'R'] },
  { label: 'S-U', letters: ['S', 'T', 'U'] },
  { label: 'V-Z', letters: ['V', 'W', 'X', 'Y', 'Z'] },
];

export function ContactDropdownWithFilter({
  contacts,
  value,
  onChange,
  placeholder = 'Seleccionar contacto',
  onAddNew,
  addNewLabel = '+ Registrar nuevo',
  disabled = false,
}: ContactDropdownWithFilterProps) {
  const [open, setOpen] = useState(false);
  const [selectedRange, setSelectedRange] = useState<string | null>(null);

  const selectedContact = useMemo(() => 
    contacts.find(c => c.id === value),
    [contacts, value]
  );

  const filteredContacts = useMemo(() => {
    if (!selectedRange) return contacts;
    
    const range = LETTER_RANGES.find(r => r.label === selectedRange);
    if (!range) return contacts;
    
    return contacts.filter(c => {
      const firstLetter = c.name.charAt(0).toUpperCase();
      return range.letters.includes(firstLetter);
    });
  }, [contacts, selectedRange]);

  const handleSelect = (contactId: string) => {
    onChange(contactId);
    setOpen(false);
  };

  const handleRangeClick = (rangeLabel: string) => {
    if (selectedRange === rangeLabel) {
      setSelectedRange(null);
    } else {
      setSelectedRange(rangeLabel);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn(
            "w-full justify-between font-normal",
            !value && "text-muted-foreground"
          )}
          disabled={disabled}
        >
          {selectedContact?.name || placeholder}
          {open ? (
            <ChevronUp className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          ) : (
            <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[300px] p-0 bg-popover border shadow-md z-50" align="start">
        {/* Letter range filter buttons */}
        <div className="p-2 border-b bg-muted/50">
          <div className="flex flex-wrap gap-1">
            <Button
              type="button"
              variant={selectedRange === null ? "default" : "outline"}
              size="sm"
              className="h-7 text-xs"
              onClick={() => setSelectedRange(null)}
            >
              Todos
            </Button>
            {LETTER_RANGES.map((range) => (
              <Button
                key={range.label}
                type="button"
                variant={selectedRange === range.label ? "default" : "outline"}
                size="sm"
                className="h-7 text-xs"
                onClick={() => handleRangeClick(range.label)}
              >
                {range.label}
              </Button>
            ))}
          </div>
        </div>

        {/* Add new option */}
        {onAddNew && (
          <>
            <button
              type="button"
              className="w-full px-3 py-2 text-left text-sm font-medium text-primary hover:bg-accent flex items-center gap-2"
              onClick={() => {
                onAddNew();
                setOpen(false);
              }}
            >
              <Plus className="h-4 w-4" />
              {addNewLabel}
            </button>
            <Separator />
          </>
        )}

        {/* Contacts list */}
        <ScrollArea className="h-[250px]">
          {filteredContacts.length === 0 ? (
            <div className="px-3 py-6 text-center text-sm text-muted-foreground">
              No se encontraron contactos
              {selectedRange && ` en el rango ${selectedRange}`}
            </div>
          ) : (
            <div className="p-1">
              {filteredContacts.map((contact) => (
                <button
                  key={contact.id}
                  type="button"
                  className={cn(
                    "w-full px-3 py-2 text-left text-sm rounded-sm hover:bg-accent flex items-center justify-between",
                    value === contact.id && "bg-accent"
                  )}
                  onClick={() => handleSelect(contact.id)}
                >
                  <span>{contact.name}</span>
                  {value === contact.id && (
                    <Check className="h-4 w-4 text-primary" />
                  )}
                </button>
              ))}
            </div>
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
