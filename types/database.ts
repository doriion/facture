/**
 * Types TypeScript générés depuis le schéma Supabase.
 * Régénérer avec : npx supabase gen types typescript --project-id bzsmhavrvurlmkfhbzyh
 * Ou via le MCP Supabase : mcp__claude_ai_Supabase__generate_typescript_types
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      clients: {
        Row: {
          adresse_ligne1: string | null;
          adresse_ligne2: string | null;
          code_postal: string | null;
          created_at: string;
          email: string | null;
          est_donneur_ordre: boolean;
          marqueur_planning: string | null;
          id: string;
          nom: string;
          notes: string | null;
          pays: string | null;
          raison_sociale: string | null;
          siret: string | null;
          telephone: string | null;
          type: string;
          updated_at: string;
          user_id: string;
          ville: string | null;
        };
        Insert: {
          adresse_ligne1?: string | null;
          adresse_ligne2?: string | null;
          code_postal?: string | null;
          created_at?: string;
          email?: string | null;
          est_donneur_ordre?: boolean;
          marqueur_planning?: string | null;
          id?: string;
          nom: string;
          notes?: string | null;
          pays?: string | null;
          raison_sociale?: string | null;
          siret?: string | null;
          telephone?: string | null;
          type?: string;
          updated_at?: string;
          user_id: string;
          ville?: string | null;
        };
        Update: {
          adresse_ligne1?: string | null;
          adresse_ligne2?: string | null;
          code_postal?: string | null;
          created_at?: string;
          email?: string | null;
          est_donneur_ordre?: boolean;
          marqueur_planning?: string | null;
          id?: string;
          nom?: string;
          notes?: string | null;
          pays?: string | null;
          raison_sociale?: string | null;
          siret?: string | null;
          telephone?: string | null;
          type?: string;
          updated_at?: string;
          user_id?: string;
          ville?: string | null;
        };
        Relationships: [];
      };
      contrats: {
        Row: {
          id: string;
          user_id: string;
          numero: string | null;
          statut: string;
          client_id: string;
          maintenance_id: string | null;
          prestataire: Json | null;
          client_snapshot: Json | null;
          adresse_site: string | null;
          contact_site: string | null;
          equipements: Json;
          redevance: number;
          remise: number;
          plafond_pieces: number;
          date_effet: string | null;
          date_echeance: string | null;
          qualite_client: string;
          mode_conclusion: string;
          occupant: string | null;
          template_version: number;
          access_token: string | null;
          token_expires_at: string | null;
          sent_at: string | null;
          signed_at: string | null;
          signataire_nom: string | null;
          signature_path: string | null;
          signature_ip: string | null;
          signature_user_agent: string | null;
          pdf_path: string | null;
          pdf_sha256: string | null;
          rappel_chatel_envoye_pour: string | null;
          rappel_visite_envoye_pour: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          numero?: string | null;
          statut?: string;
          client_id: string;
          maintenance_id?: string | null;
          prestataire?: Json | null;
          client_snapshot?: Json | null;
          adresse_site?: string | null;
          contact_site?: string | null;
          equipements?: Json;
          redevance?: number;
          remise?: number;
          plafond_pieces?: number;
          date_effet?: string | null;
          date_echeance?: string | null;
          qualite_client?: string;
          mode_conclusion?: string;
          occupant?: string | null;
          template_version?: number;
          access_token?: string | null;
          token_expires_at?: string | null;
          sent_at?: string | null;
          signed_at?: string | null;
          signataire_nom?: string | null;
          signature_path?: string | null;
          signature_ip?: string | null;
          signature_user_agent?: string | null;
          pdf_path?: string | null;
          pdf_sha256?: string | null;
          rappel_chatel_envoye_pour?: string | null;
          rappel_visite_envoye_pour?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          numero?: string | null;
          statut?: string;
          client_id?: string;
          maintenance_id?: string | null;
          prestataire?: Json | null;
          client_snapshot?: Json | null;
          adresse_site?: string | null;
          contact_site?: string | null;
          equipements?: Json;
          redevance?: number;
          remise?: number;
          plafond_pieces?: number;
          date_effet?: string | null;
          date_echeance?: string | null;
          qualite_client?: string;
          mode_conclusion?: string;
          occupant?: string | null;
          template_version?: number;
          access_token?: string | null;
          token_expires_at?: string | null;
          sent_at?: string | null;
          signed_at?: string | null;
          signataire_nom?: string | null;
          signature_path?: string | null;
          signature_ip?: string | null;
          signature_user_agent?: string | null;
          pdf_path?: string | null;
          pdf_sha256?: string | null;
          rappel_chatel_envoye_pour?: string | null;
          rappel_visite_envoye_pour?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contrats_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contrats_maintenance_id_fkey";
            columns: ["maintenance_id"];
            isOneToOne: false;
            referencedRelation: "contrats_maintenance";
            referencedColumns: ["id"];
          },
        ];
      };
      contrats_maintenance: {
        Row: {
          client_id: string;
          created_at: string;
          date_debut: string;
          date_fin: string | null;
          equipement: string | null;
          equipement_num_serie: string | null;
          frequence: string;
          id: string;
          intitule: string | null;
          notes: string | null;
          prix_annuel_ht: number;
          prochaine_visite: string | null;
          prochaine_visite_heure: string | null;
          confirmation_envoyee_pour: string | null;
          confirmation_envoyee_le: string | null;
          rappel_veille_envoye_pour: string | null;
          rappel_envoye_pour: string | null;
          statut: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          client_id: string;
          created_at?: string;
          date_debut: string;
          date_fin?: string | null;
          equipement?: string | null;
          equipement_num_serie?: string | null;
          frequence?: string;
          id?: string;
          intitule?: string | null;
          notes?: string | null;
          prix_annuel_ht: number;
          prochaine_visite?: string | null;
          prochaine_visite_heure?: string | null;
          confirmation_envoyee_pour?: string | null;
          confirmation_envoyee_le?: string | null;
          rappel_veille_envoye_pour?: string | null;
          rappel_envoye_pour?: string | null;
          statut?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          client_id?: string;
          created_at?: string;
          date_debut?: string;
          date_fin?: string | null;
          equipement?: string | null;
          equipement_num_serie?: string | null;
          frequence?: string;
          id?: string;
          intitule?: string | null;
          notes?: string | null;
          prix_annuel_ht?: number;
          prochaine_visite?: string | null;
          prochaine_visite_heure?: string | null;
          confirmation_envoyee_pour?: string | null;
          confirmation_envoyee_le?: string | null;
          rappel_veille_envoye_pour?: string | null;
          rappel_envoye_pour?: string | null;
          statut?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contrats_maintenance_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
        ];
      };
      declarations_urssaf: {
        Row: {
          id: string;
          user_id: string;
          periode_label: string;
          periode_start: string;
          periode_end: string;
          montant_declare: number;
          ventilation: Json;
          declare_le: string;
          notes: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          periode_label: string;
          periode_start: string;
          periode_end: string;
          montant_declare: number;
          ventilation?: Json;
          declare_le?: string;
          notes?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          periode_label?: string;
          periode_start?: string;
          periode_end?: string;
          montant_declare?: number;
          ventilation?: Json;
          declare_le?: string;
          notes?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      taches_journal: {
        Row: {
          id: string;
          user_id: string;
          tache: string;
          date_execution: string;
          statut: string;
          details: string | null;
          dry_run: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          tache: string;
          date_execution?: string;
          statut: string;
          details?: string | null;
          dry_run?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          tache?: string;
          date_execution?: string;
          statut?: string;
          details?: string | null;
          dry_run?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      interventions_series: {
        Row: {
          id: string;
          user_id: string;
          frequence: string;
          intervalle: number;
          date_debut: string;
          date_fin: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          frequence: string;
          intervalle?: number;
          date_debut: string;
          date_fin: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          frequence?: string;
          intervalle?: number;
          date_debut?: string;
          date_fin?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      push_abonnements: {
        Row: {
          id: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          appareil: string | null;
          created_at: string;
          derniere_utilisation: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          appareil?: string | null;
          created_at?: string;
          derniere_utilisation?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          endpoint?: string;
          p256dh?: string;
          auth?: string;
          appareil?: string | null;
          created_at?: string;
          derniere_utilisation?: string | null;
        };
        Relationships: [];
      };
      visites_propositions: {
        Row: {
          id: string;
          user_id: string;
          contrat_id: string;
          token: string;
          origine: string;
          date_proposee: string;
          heure_proposee: string | null;
          creneaux: Json;
          statut: string;
          choix_date: string | null;
          choix_debut: string | null;
          choix_fin: string | null;
          message_client: string | null;
          intervention_id: string | null;
          envoyee_le: string;
          expire_le: string;
          repondu_le: string | null;
          relance_le: string | null;
          artisan_prevenu_le: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          contrat_id: string;
          token: string;
          origine?: string;
          date_proposee: string;
          heure_proposee?: string | null;
          creneaux?: Json;
          statut?: string;
          choix_date?: string | null;
          choix_debut?: string | null;
          choix_fin?: string | null;
          message_client?: string | null;
          intervention_id?: string | null;
          envoyee_le?: string;
          expire_le: string;
          repondu_le?: string | null;
          relance_le?: string | null;
          artisan_prevenu_le?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          contrat_id?: string;
          token?: string;
          origine?: string;
          date_proposee?: string;
          heure_proposee?: string | null;
          creneaux?: Json;
          statut?: string;
          choix_date?: string | null;
          choix_debut?: string | null;
          choix_fin?: string | null;
          message_client?: string | null;
          intervention_id?: string | null;
          envoyee_le?: string;
          expire_le?: string;
          repondu_le?: string | null;
          relance_le?: string | null;
          artisan_prevenu_le?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      demandes_planning: {
        Row: {
          id: string;
          user_id: string;
          lot_id: string;
          date_jour: string;
          heure_debut: string;
          heure_fin: string;
          demandeur_nom: string;
          demandeur_contact: string | null;
          message: string | null;
          couleur: string | null;
          chantier: string | null;
          adresse: string | null;
          statut: string;
          intervention_id: string | null;
          created_at: string;
          traitee_le: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          lot_id: string;
          date_jour: string;
          heure_debut: string;
          heure_fin: string;
          demandeur_nom: string;
          demandeur_contact?: string | null;
          message?: string | null;
          couleur?: string | null;
          chantier?: string | null;
          adresse?: string | null;
          statut?: string;
          intervention_id?: string | null;
          created_at?: string;
          traitee_le?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          lot_id?: string;
          date_jour?: string;
          heure_debut?: string;
          heure_fin?: string;
          demandeur_nom?: string;
          demandeur_contact?: string | null;
          message?: string | null;
          couleur?: string | null;
          chantier?: string | null;
          adresse?: string | null;
          statut?: string;
          intervention_id?: string | null;
          created_at?: string;
          traitee_le?: string | null;
        };
        Relationships: [];
      };
      taches: {
        Row: {
          id: string;
          user_id: string;
          titre: string;
          notes: string | null;
          date_echeance: string | null;
          heure: string | null;
          priorite: string;
          fait: boolean;
          fait_le: string | null;
          client_id: string | null;
          intervention_id: string | null;
          devis_id: string | null;
          facture_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          titre: string;
          notes?: string | null;
          date_echeance?: string | null;
          heure?: string | null;
          priorite?: string;
          fait?: boolean;
          fait_le?: string | null;
          client_id?: string | null;
          intervention_id?: string | null;
          devis_id?: string | null;
          facture_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          titre?: string;
          notes?: string | null;
          date_echeance?: string | null;
          heure?: string | null;
          priorite?: string;
          fait?: boolean;
          fait_le?: string | null;
          client_id?: string | null;
          intervention_id?: string | null;
          devis_id?: string | null;
          facture_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "taches_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "taches_intervention_id_fkey";
            columns: ["intervention_id"];
            isOneToOne: false;
            referencedRelation: "interventions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "taches_devis_id_fkey";
            columns: ["devis_id"];
            isOneToOne: false;
            referencedRelation: "devis";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "taches_facture_id_fkey";
            columns: ["facture_id"];
            isOneToOne: false;
            referencedRelation: "factures";
            referencedColumns: ["id"];
          },
        ];
      };
      agenda_couleurs_evenements: {
        Row: {
          id: string;
          user_id: string;
          evenement_cle: string;
          couleur: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          evenement_cle: string;
          couleur: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          evenement_cle?: string;
          couleur?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      bareme_entretien_postes: {
        Row: {
          id: string;
          user_id: string;
          code: string;
          groupe: string;
          libelle: string;
          unite: string;
          tranches: Json;
          ordre: number;
          actif: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          code: string;
          groupe: string;
          libelle: string;
          unite?: string;
          tranches?: Json;
          ordre?: number;
          actif?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          code?: string;
          groupe?: string;
          libelle?: string;
          unite?: string;
          tranches?: Json;
          ordre?: number;
          actif?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      bareme_entretien_zones: {
        Row: {
          id: string;
          user_id: string;
          code: string;
          libelle: string;
          distance_km: number;
          peage: number;
          temps_route_h: number;
          ordre: number;
          actif: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          code: string;
          libelle: string;
          distance_km?: number;
          peage?: number;
          temps_route_h?: number;
          ordre?: number;
          actif?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          code?: string;
          libelle?: string;
          distance_km?: number;
          peage?: number;
          temps_route_h?: number;
          ordre?: number;
          actif?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      bareme_entretien_reglages: {
        Row: {
          user_id: string;
          tarif_km: number;
          taux_horaire: number;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          tarif_km?: number;
          taux_horaire?: number;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          tarif_km?: number;
          taux_horaire?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      taches_photos: {
        Row: {
          id: string;
          user_id: string;
          tache_id: string;
          storage_path: string;
          ordre: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          tache_id: string;
          storage_path: string;
          ordre?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          tache_id?: string;
          storage_path?: string;
          ordre?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "taches_photos_tache_id_fkey";
            columns: ["tache_id"];
            isOneToOne: false;
            referencedRelation: "taches";
            referencedColumns: ["id"];
          },
        ];
      };
      taux_cotisations: {
        Row: {
          id: string;
          user_id: string;
          date_debut: string;
          libelle: string;
          taux_social: number;
          taux_cfp: number;
          taux_vl: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          date_debut: string;
          libelle: string;
          taux_social: number;
          taux_cfp?: number;
          taux_vl?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          date_debut?: string;
          libelle?: string;
          taux_social?: number;
          taux_cfp?: number;
          taux_vl?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      devis: {
        Row: {
          aides_financieres: Json;
          client_id: string;
          conditions: string | null;
          emetteur: Json | null;
          acompte_pct: number | null;
          acompte_montant: number | null;
          signe_a_domicile: boolean;
          mode_conclusion: string;
          adresse_chantier: string | null;
          created_at: string;
          date_debut_travaux: string | null;
          date_emission: string;
          date_signature: string | null;
          date_validite: string;
          duree_estimee_jours: number | null;
          email_envoye_le: string | null;
          equipement_info: Json;
          est_modele: boolean;
          facture_id: string | null;
          id: string;
          notes: string | null;
          nom_modele: string | null;
          numero: string;
          pdf_url: string | null;
          performances_energetiques: Json;
          pdf_template_version: number | null;
          signature_client_url: string | null;
          signataire_nom: string | null;
          access_token: string | null;
          token_expires_at: string | null;
          signe_le: string | null;
          signature_ip: string | null;
          signature_user_agent: string | null;
          signature_origine: string | null;
          retour_signe_url: string | null;
          retour_signe_mime: string | null;
          statut: string;
          total_ht: number;
          type_activite: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          aides_financieres?: Json;
          client_id: string;
          conditions?: string | null;
          emetteur?: Json | null;
          acompte_pct?: number | null;
          acompte_montant?: number | null;
          signe_a_domicile?: boolean;
          mode_conclusion?: string;
          adresse_chantier?: string | null;
          created_at?: string;
          date_debut_travaux?: string | null;
          date_emission?: string;
          date_signature?: string | null;
          date_validite?: string;
          duree_estimee_jours?: number | null;
          email_envoye_le?: string | null;
          equipement_info?: Json;
          est_modele?: boolean;
          facture_id?: string | null;
          id?: string;
          notes?: string | null;
          nom_modele?: string | null;
          numero: string;
          pdf_url?: string | null;
          performances_energetiques?: Json;
          pdf_template_version?: number | null;
          signature_client_url?: string | null;
          signataire_nom?: string | null;
          access_token?: string | null;
          token_expires_at?: string | null;
          signe_le?: string | null;
          signature_ip?: string | null;
          signature_user_agent?: string | null;
          signature_origine?: string | null;
          retour_signe_url?: string | null;
          retour_signe_mime?: string | null;
          statut?: string;
          total_ht?: number;
          type_activite?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          aides_financieres?: Json;
          client_id?: string;
          conditions?: string | null;
          emetteur?: Json | null;
          acompte_pct?: number | null;
          acompte_montant?: number | null;
          signe_a_domicile?: boolean;
          mode_conclusion?: string;
          adresse_chantier?: string | null;
          created_at?: string;
          date_debut_travaux?: string | null;
          date_emission?: string;
          date_signature?: string | null;
          date_validite?: string;
          duree_estimee_jours?: number | null;
          email_envoye_le?: string | null;
          equipement_info?: Json;
          est_modele?: boolean;
          facture_id?: string | null;
          id?: string;
          notes?: string | null;
          nom_modele?: string | null;
          numero?: string;
          pdf_url?: string | null;
          performances_energetiques?: Json;
          pdf_template_version?: number | null;
          signature_client_url?: string | null;
          signataire_nom?: string | null;
          access_token?: string | null;
          token_expires_at?: string | null;
          signe_le?: string | null;
          signature_ip?: string | null;
          signature_user_agent?: string | null;
          signature_origine?: string | null;
          retour_signe_url?: string | null;
          retour_signe_mime?: string | null;
          statut?: string;
          total_ht?: number;
          type_activite?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "devis_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "devis_facture_id_fkey";
            columns: ["facture_id"];
            isOneToOne: false;
            referencedRelation: "factures";
            referencedColumns: ["id"];
          },
        ];
      };
      devis_lignes: {
        Row: {
          created_at: string;
          designation: string;
          devis_id: string;
          id: string;
          nature_fiscale: string;
          type: string;
          ordre: number;
          prix_unitaire_ht: number;
          prix_achat_ttc_unitaire: number | null;
          fournisseur: string | null;
          quantite: number;
          total_ht: number;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          designation: string;
          devis_id: string;
          id?: string;
          nature_fiscale?: string;
          type?: string;
          ordre?: number;
          prix_unitaire_ht: number;
          prix_achat_ttc_unitaire?: number | null;
          fournisseur?: string | null;
          quantite?: number;
          total_ht: number;
          user_id: string;
        };
        Update: {
          created_at?: string;
          designation?: string;
          devis_id?: string;
          prix_achat_ttc_unitaire?: number | null;
          fournisseur?: string | null;
          id?: string;
          nature_fiscale?: string;
          type?: string;
          ordre?: number;
          prix_unitaire_ht?: number;
          quantite?: number;
          total_ht?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "devis_lignes_devis_id_fkey";
            columns: ["devis_id"];
            isOneToOne: false;
            referencedRelation: "devis";
            referencedColumns: ["id"];
          },
        ];
      };
      factures: {
        Row: {
          aides_financieres: Json;
          client_id: string;
          conditions_paiement: string | null;
          emetteur: Json | null;
          exclure_relances_auto: boolean;
          created_at: string;
          date_echeance: string;
          date_emission: string;
          date_prestation: string | null;
          date_prestation_fin: string | null;
          adresse_chantier: string | null;
          devis_id: string | null;
          date_annulation: string | null;
          motif_annulation: string | null;
          type_facture: string;
          facture_parent_id: string | null;
          pourcentage_acompte: number | null;
          mode_avoir: string | null;
          motif_avoir: string | null;
          email_envoye_le: string | null;
          equipement_info: Json;
          id: string;
          notes: string | null;
          numero: string;
          pdf_url: string | null;
          statut: string;
          total_ht: number;
          type_activite: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          aides_financieres?: Json;
          client_id: string;
          conditions_paiement?: string | null;
          emetteur?: Json | null;
          exclure_relances_auto?: boolean;
          created_at?: string;
          date_echeance: string;
          date_emission?: string;
          date_prestation?: string | null;
          date_prestation_fin?: string | null;
          adresse_chantier?: string | null;
          devis_id?: string | null;
          date_annulation?: string | null;
          motif_annulation?: string | null;
          type_facture?: string;
          facture_parent_id?: string | null;
          pourcentage_acompte?: number | null;
          mode_avoir?: string | null;
          motif_avoir?: string | null;
          email_envoye_le?: string | null;
          equipement_info?: Json;
          id?: string;
          notes?: string | null;
          numero: string;
          pdf_url?: string | null;
          statut?: string;
          total_ht?: number;
          type_activite?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          aides_financieres?: Json;
          client_id?: string;
          conditions_paiement?: string | null;
          emetteur?: Json | null;
          exclure_relances_auto?: boolean;
          created_at?: string;
          date_echeance?: string;
          date_emission?: string;
          date_prestation?: string | null;
          date_prestation_fin?: string | null;
          adresse_chantier?: string | null;
          devis_id?: string | null;
          date_annulation?: string | null;
          motif_annulation?: string | null;
          type_facture?: string;
          facture_parent_id?: string | null;
          pourcentage_acompte?: number | null;
          mode_avoir?: string | null;
          motif_avoir?: string | null;
          email_envoye_le?: string | null;
          equipement_info?: Json;
          id?: string;
          notes?: string | null;
          numero?: string;
          pdf_url?: string | null;
          statut?: string;
          total_ht?: number;
          type_activite?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "factures_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
        ];
      };
      factures_lignes: {
        Row: {
          created_at: string;
          designation: string;
          facture_id: string;
          id: string;
          nature_fiscale: string;
          type: string;
          ordre: number;
          prix_unitaire_ht: number;
          prix_achat_ttc_unitaire: number | null;
          fournisseur: string | null;
          quantite: number;
          total_ht: number;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          designation: string;
          facture_id: string;
          id?: string;
          nature_fiscale?: string;
          type?: string;
          ordre?: number;
          prix_unitaire_ht: number;
          prix_achat_ttc_unitaire?: number | null;
          fournisseur?: string | null;
          quantite?: number;
          total_ht: number;
          user_id: string;
        };
        Update: {
          created_at?: string;
          designation?: string;
          facture_id?: string;
          prix_achat_ttc_unitaire?: number | null;
          fournisseur?: string | null;
          id?: string;
          nature_fiscale?: string;
          type?: string;
          ordre?: number;
          prix_unitaire_ht?: number;
          quantite?: number;
          total_ht?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "factures_lignes_facture_id_fkey";
            columns: ["facture_id"];
            isOneToOne: false;
            referencedRelation: "factures";
            referencedColumns: ["id"];
          },
        ];
      };
      external_events_importes: {
        Row: {
          id: string;
          user_id: string;
          external_uid: string;
          fallback_key: string | null;
          intervention_id: string | null;
          snapshot_title: string | null;
          snapshot_date_start: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          external_uid: string;
          fallback_key?: string | null;
          intervention_id?: string | null;
          snapshot_title?: string | null;
          snapshot_date_start?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          external_uid?: string;
          fallback_key?: string | null;
          intervention_id?: string | null;
          snapshot_title?: string | null;
          snapshot_date_start?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      facture_external_events: {
        Row: {
          id: string;
          user_id: string;
          facture_id: string;
          source: string;
          external_uid: string;
          fallback_key: string | null;
          snapshot_title: string | null;
          snapshot_date_start: string | null;
          snapshot_date_end: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          facture_id: string;
          source?: string;
          external_uid: string;
          fallback_key?: string | null;
          snapshot_title?: string | null;
          snapshot_date_start?: string | null;
          snapshot_date_end?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          facture_id?: string;
          source?: string;
          external_uid?: string;
          fallback_key?: string | null;
          snapshot_title?: string | null;
          snapshot_date_start?: string | null;
          snapshot_date_end?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "facture_external_events_facture_id_fkey";
            columns: ["facture_id"];
            isOneToOne: false;
            referencedRelation: "factures";
            referencedColumns: ["id"];
          },
        ];
      };
      intervention_photos: {
        Row: {
          id: string;
          user_id: string;
          intervention_id: string;
          storage_path: string;
          legende: string | null;
          moment: string | null;
          ordre: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          intervention_id: string;
          storage_path: string;
          legende?: string | null;
          moment?: string | null;
          ordre?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          intervention_id?: string;
          storage_path?: string;
          legende?: string | null;
          moment?: string | null;
          ordre?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "intervention_photos_intervention_id_fkey";
            columns: ["intervention_id"];
            isOneToOne: false;
            referencedRelation: "interventions";
            referencedColumns: ["id"];
          },
        ];
      };
      intervention_signatures: {
        Row: {
          id: string;
          user_id: string;
          intervention_id: string;
          role: string;
          signataire_nom: string;
          signataire_qualite: string | null;
          storage_path: string;
          signe_le: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          intervention_id: string;
          role: string;
          signataire_nom: string;
          signataire_qualite?: string | null;
          storage_path: string;
          signe_le?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          intervention_id?: string;
          role?: string;
          signataire_nom?: string;
          signataire_qualite?: string | null;
          storage_path?: string;
          signe_le?: string;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "intervention_signatures_intervention_id_fkey";
            columns: ["intervention_id"];
            isOneToOne: false;
            referencedRelation: "interventions";
            referencedColumns: ["id"];
          },
        ];
      };
      intervention_bons: {
        Row: {
          id: string;
          user_id: string;
          intervention_id: string;
          storage_path: string;
          donnees: Json;
          envoye_le: string | null;
          destinataire: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          intervention_id: string;
          storage_path: string;
          donnees?: Json;
          envoye_le?: string | null;
          destinataire?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          intervention_id?: string;
          storage_path?: string;
          donnees?: Json;
          envoye_le?: string | null;
          destinataire?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "intervention_bons_intervention_id_fkey";
            columns: ["intervention_id"];
            isOneToOne: false;
            referencedRelation: "interventions";
            referencedColumns: ["id"];
          },
        ];
      };
      intervention_cerfa: {
        Row: {
          id: string;
          user_id: string;
          intervention_id: string;
          storage_path: string;
          donnees: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          intervention_id: string;
          storage_path: string;
          donnees?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          intervention_id?: string;
          storage_path?: string;
          donnees?: Json;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "intervention_cerfa_intervention_id_fkey";
            columns: ["intervention_id"];
            isOneToOne: false;
            referencedRelation: "interventions";
            referencedColumns: ["id"];
          },
        ];
      };
      interventions: {
        Row: {
          a_facturer: boolean;
          client_id: string | null;
          created_at: string;
          date_intervention: string;
          date_fin: string | null;
          heure_debut: string | null;
          heure_fin: string | null;
          description: string | null;
          duree_minutes: number | null;
          equipement_marque: string | null;
          equipement_modele: string | null;
          equipement_num_serie: string | null;
          etancheite_controle: boolean | null;
          etancheite_detecteur: string | null;
          etancheite_detecteur_controle_le: string | null;
          etancheite_fuite: boolean | null;
          etancheite_fuite_localisation: string | null;
          facture_id: string | null;
          donneur_ordre_id: string | null;
          fluide_charge_totale_kg: number | null;
          fluide_frigo_kg_ajoute: number | null;
          fluide_frigo_kg_recupere: number | null;
          fluide_frigo_type: string | null;
          fluide_observations: string | null;
          est_fiche_gaz: boolean;
          fiche_numero: string | null;
          natures_cerfa: string[];
          equipement_type: string | null;
          equipement_repere: string | null;
          fluide_manipulations: Json;
          detection_permanente: boolean;
          fuite_reparation: string | null;
          bon_devis_numero: string | null;
          bon_objet: string | null;
          bon_reserves: string | null;
          bon_reserves_texte: string | null;
          signature_token: string | null;
          signature_token_expires_at: string | null;
          signature_demandee_le: string | null;
          nature_autre: string | null;
          dechets_bsff: string | null;
          dechets_contenants: string | null;
          dechets_destination: string | null;
          id: string;
          notes: string | null;
          rappel_push_envoye_le: string | null;
          serie_id: string | null;
          supprime_le: string | null;
          type: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          a_facturer?: boolean;
          client_id?: string | null;
          created_at?: string;
          date_intervention: string;
          date_fin?: string | null;
          heure_debut?: string | null;
          heure_fin?: string | null;
          description?: string | null;
          duree_minutes?: number | null;
          equipement_marque?: string | null;
          equipement_modele?: string | null;
          equipement_num_serie?: string | null;
          etancheite_controle?: boolean | null;
          etancheite_detecteur?: string | null;
          etancheite_detecteur_controle_le?: string | null;
          etancheite_fuite?: boolean | null;
          etancheite_fuite_localisation?: string | null;
          facture_id?: string | null;
          donneur_ordre_id?: string | null;
          fluide_charge_totale_kg?: number | null;
          fluide_frigo_kg_ajoute?: number | null;
          fluide_frigo_kg_recupere?: number | null;
          fluide_frigo_type?: string | null;
          fluide_observations?: string | null;
          est_fiche_gaz?: boolean;
          fiche_numero?: string | null;
          natures_cerfa?: string[];
          equipement_type?: string | null;
          equipement_repere?: string | null;
          fluide_manipulations?: Json;
          detection_permanente?: boolean;
          fuite_reparation?: string | null;
          bon_devis_numero?: string | null;
          bon_objet?: string | null;
          bon_reserves?: string | null;
          bon_reserves_texte?: string | null;
          signature_token?: string | null;
          signature_token_expires_at?: string | null;
          signature_demandee_le?: string | null;
          nature_autre?: string | null;
          dechets_bsff?: string | null;
          dechets_contenants?: string | null;
          dechets_destination?: string | null;
          id?: string;
          notes?: string | null;
          rappel_push_envoye_le?: string | null;
          serie_id?: string | null;
          supprime_le?: string | null;
          type?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          a_facturer?: boolean;
          client_id?: string | null;
          created_at?: string;
          date_intervention?: string;
          date_fin?: string | null;
          heure_debut?: string | null;
          heure_fin?: string | null;
          description?: string | null;
          duree_minutes?: number | null;
          equipement_marque?: string | null;
          equipement_modele?: string | null;
          equipement_num_serie?: string | null;
          etancheite_controle?: boolean | null;
          etancheite_detecteur?: string | null;
          etancheite_detecteur_controle_le?: string | null;
          etancheite_fuite?: boolean | null;
          etancheite_fuite_localisation?: string | null;
          facture_id?: string | null;
          donneur_ordre_id?: string | null;
          fluide_charge_totale_kg?: number | null;
          fluide_frigo_kg_ajoute?: number | null;
          fluide_frigo_kg_recupere?: number | null;
          fluide_frigo_type?: string | null;
          fluide_observations?: string | null;
          est_fiche_gaz?: boolean;
          fiche_numero?: string | null;
          natures_cerfa?: string[];
          equipement_type?: string | null;
          equipement_repere?: string | null;
          fluide_manipulations?: Json;
          detection_permanente?: boolean;
          fuite_reparation?: string | null;
          bon_devis_numero?: string | null;
          bon_objet?: string | null;
          bon_reserves?: string | null;
          bon_reserves_texte?: string | null;
          signature_token?: string | null;
          signature_token_expires_at?: string | null;
          signature_demandee_le?: string | null;
          nature_autre?: string | null;
          dechets_bsff?: string | null;
          dechets_contenants?: string | null;
          dechets_destination?: string | null;
          id?: string;
          notes?: string | null;
          rappel_push_envoye_le?: string | null;
          serie_id?: string | null;
          supprime_le?: string | null;
          type?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "interventions_serie_id_fkey";
            columns: ["serie_id"];
            isOneToOne: false;
            referencedRelation: "interventions_series";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "interventions_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "interventions_facture_id_fkey";
            columns: ["facture_id"];
            isOneToOne: false;
            referencedRelation: "factures";
            referencedColumns: ["id"];
          },
        ];
      };
      numerotation: {
        Row: {
          annee: number;
          dernier_numero: number;
          type_document: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          annee: number;
          dernier_numero?: number;
          type_document: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          annee?: number;
          dernier_numero?: number;
          type_document?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      paiements: {
        Row: {
          created_at: string;
          date_paiement: string;
          facture_id: string;
          id: string;
          mode: string;
          montant: number;
          notes: string | null;
          reference: string | null;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          date_paiement: string;
          facture_id: string;
          id?: string;
          mode?: string;
          montant: number;
          notes?: string | null;
          reference?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          date_paiement?: string;
          facture_id?: string;
          id?: string;
          mode?: string;
          montant?: number;
          notes?: string | null;
          reference?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "paiements_facture_id_fkey";
            columns: ["facture_id"];
            isOneToOne: false;
            referencedRelation: "factures";
            referencedColumns: ["id"];
          },
        ];
      };
      produits_services: {
        Row: {
          actif: boolean;
          categorie: string;
          created_at: string;
          description: string | null;
          designation: string;
          id: string;
          nature_fiscale: string;
          prix_ht: number;
          prix_achat_ttc: number | null;
          fournisseur: string | null;
          tva_taux_suggere: number | null;
          unite: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          actif?: boolean;
          categorie?: string;
          created_at?: string;
          description?: string | null;
          designation: string;
          id?: string;
          nature_fiscale?: string;
          prix_ht: number;
          prix_achat_ttc?: number | null;
          fournisseur?: string | null;
          tva_taux_suggere?: number | null;
          unite?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          actif?: boolean;
          categorie?: string;
          created_at?: string;
          description?: string | null;
          designation?: string;
          nature_fiscale?: string;
          id?: string;
          prix_ht?: number;
          prix_achat_ttc?: number | null;
          fournisseur?: string | null;
          tva_taux_suggere?: number | null;
          unite?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      relances: {
        Row: {
          automatique: boolean;
          created_at: string;
          destinataire: string;
          envoyee_le: string;
          facture_id: string;
          id: string;
          jours_retard: number;
          user_id: string;
        };
        Insert: {
          automatique?: boolean;
          created_at?: string;
          destinataire: string;
          envoyee_le?: string;
          facture_id: string;
          id?: string;
          jours_retard: number;
          user_id: string;
        };
        Update: {
          automatique?: boolean;
          created_at?: string;
          destinataire?: string;
          envoyee_le?: string;
          facture_id?: string;
          id?: string;
          jours_retard?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "relances_facture_id_fkey";
            columns: ["facture_id"];
            isOneToOne: false;
            referencedRelation: "factures";
            referencedColumns: ["id"];
          },
        ];
      };
      profil_entreprise: {
        Row: {
          adresse_ligne1: string | null;
          adresse_ligne2: string | null;
          assureur_decennale: string | null;
          assureur_decennale_adresse: string | null;
          decennale_valide_jusquau: string | null;
          decennale_activites: string | null;
          fluides_valide_jusquau: string | null;
          auto_sauvegarde_active: boolean;
          auto_relances_active: boolean;
          relances_delai_jours: number;
          auto_rappels_active: boolean;
          rappels_fenetre_jours: number;
          auto_chatel_active: boolean;
          automatisations_simulation: boolean;
          auto_email_taches_active: boolean;
          urssaf_periodicite: string;
          auto_rappels_push_active: boolean;
          rappels_push_delai_minutes: number;
          duree_validite_devis_jours: number;
          assujetti_tva: boolean;
          banque_nom: string | null;
          bic: string | null;
          calendar_token: string | null;
          planning_token: string | null;
          agenda_couleurs: Json;
          horaires_visites: Json;
          external_calendar_url: string | null;
          code_ape: string | null;
          code_postal: string | null;
          conditions_paiement_default: string | null;
          created_at: string;
          email_pro: string | null;
          escompte_text: string | null;
          iban: string | null;
          id: string;
          logo_url: string | null;
          signature_url: string | null;
          mediateur_adresse: string | null;
          mediateur_nom: string | null;
          mediateur_site_web: string | null;
          nom: string | null;
          nom_commercial: string | null;
          num_assurance_decennale: string | null;
          num_attestation_fluides_frigo: string | null;
          num_rge_qualipac: string | null;
          num_rm: string | null;
          pays: string | null;
          penalites_retard_text: string | null;
          prenom: string | null;
          siren: string | null;
          siret: string | null;
          site_web: string | null;
          telephone: string | null;
          updated_at: string;
          user_id: string;
          ville: string | null;
          zone_couverture_decennale: string | null;
        };
        Insert: {
          adresse_ligne1?: string | null;
          adresse_ligne2?: string | null;
          assureur_decennale?: string | null;
          assureur_decennale_adresse?: string | null;
          decennale_valide_jusquau?: string | null;
          decennale_activites?: string | null;
          fluides_valide_jusquau?: string | null;
          auto_sauvegarde_active?: boolean;
          auto_relances_active?: boolean;
          relances_delai_jours?: number;
          auto_rappels_active?: boolean;
          rappels_fenetre_jours?: number;
          auto_chatel_active?: boolean;
          automatisations_simulation?: boolean;
          auto_email_taches_active?: boolean;
          urssaf_periodicite?: string;
          auto_rappels_push_active?: boolean;
          rappels_push_delai_minutes?: number;
          duree_validite_devis_jours?: number;
          assujetti_tva?: boolean;
          banque_nom?: string | null;
          bic?: string | null;
          calendar_token?: string | null;
          planning_token?: string | null;
          agenda_couleurs?: Json;
          horaires_visites?: Json;
          external_calendar_url?: string | null;
          code_ape?: string | null;
          code_postal?: string | null;
          conditions_paiement_default?: string | null;
          created_at?: string;
          email_pro?: string | null;
          escompte_text?: string | null;
          iban?: string | null;
          id?: string;
          logo_url?: string | null;
          signature_url?: string | null;
          mediateur_adresse?: string | null;
          mediateur_nom?: string | null;
          mediateur_site_web?: string | null;
          nom?: string | null;
          nom_commercial?: string | null;
          num_assurance_decennale?: string | null;
          num_attestation_fluides_frigo?: string | null;
          num_rge_qualipac?: string | null;
          num_rm?: string | null;
          pays?: string | null;
          penalites_retard_text?: string | null;
          prenom?: string | null;
          siren?: string | null;
          siret?: string | null;
          site_web?: string | null;
          telephone?: string | null;
          updated_at?: string;
          user_id: string;
          ville?: string | null;
          zone_couverture_decennale?: string | null;
        };
        Update: {
          adresse_ligne1?: string | null;
          adresse_ligne2?: string | null;
          assureur_decennale?: string | null;
          assureur_decennale_adresse?: string | null;
          decennale_valide_jusquau?: string | null;
          decennale_activites?: string | null;
          fluides_valide_jusquau?: string | null;
          auto_sauvegarde_active?: boolean;
          auto_relances_active?: boolean;
          relances_delai_jours?: number;
          auto_rappels_active?: boolean;
          rappels_fenetre_jours?: number;
          auto_chatel_active?: boolean;
          automatisations_simulation?: boolean;
          auto_email_taches_active?: boolean;
          urssaf_periodicite?: string;
          auto_rappels_push_active?: boolean;
          rappels_push_delai_minutes?: number;
          duree_validite_devis_jours?: number;
          assujetti_tva?: boolean;
          banque_nom?: string | null;
          bic?: string | null;
          calendar_token?: string | null;
          planning_token?: string | null;
          agenda_couleurs?: Json;
          horaires_visites?: Json;
          external_calendar_url?: string | null;
          code_ape?: string | null;
          code_postal?: string | null;
          conditions_paiement_default?: string | null;
          created_at?: string;
          email_pro?: string | null;
          escompte_text?: string | null;
          iban?: string | null;
          id?: string;
          logo_url?: string | null;
          signature_url?: string | null;
          mediateur_adresse?: string | null;
          mediateur_nom?: string | null;
          mediateur_site_web?: string | null;
          nom?: string | null;
          nom_commercial?: string | null;
          num_assurance_decennale?: string | null;
          num_attestation_fluides_frigo?: string | null;
          num_rge_qualipac?: string | null;
          num_rm?: string | null;
          pays?: string | null;
          penalites_retard_text?: string | null;
          prenom?: string | null;
          siren?: string | null;
          siret?: string | null;
          site_web?: string | null;
          telephone?: string | null;
          updated_at?: string;
          user_id?: string;
          ville?: string | null;
          zone_couverture_decennale?: string | null;
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      next_document_number: { Args: { p_type: string }; Returns: string };
      /** Séquence dédiée aux avoirs : « A-AAAA-NNNN ». */
      next_avoir_number: { Args: Record<string, never>; Returns: string };
      remplacer_lignes_document: {
        Args: {
          p_type: string;
          p_document_id: string;
          p_lignes: Json;
        };
        /** Nombre de lignes insérées. */
        Returns: number;
      };
      ensure_calendar_token: {
        Args: { p_force?: boolean };
        Returns: string;
      };
      calendar_events_for_token: {
        Args: { p_token: string };
        Returns: Array<{
          kind: string;
          ev_id: string;
          date_start: string;
          date_end: string;
          heure_debut: string | null;
          heure_fin: string | null;
          title: string;
          description: string | null;
          client_nom: string | null;
          statut: string | null;
          numero: string | null;
          type_activite: string | null;
          facture_emise: boolean | null;
        }>;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
